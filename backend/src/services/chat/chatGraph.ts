import { createHash } from 'node:crypto'

import { END, START, StateGraph } from '@langchain/langgraph'

import { env } from '../../config/env.js'
import { AppError } from '../../utils/errors.js'
import {
  ChatRequestSchema,
  type ChatCitation,
  type ChatRequest,
  type ChatSource,
  type KanshanChatReply,
} from '../../schemas/chat.js'
import { ZhidaChatModel } from './chatModel.js'
import {
  buildChatMessages,
  buildFallbackAnswer,
  CITATION_RETRY_HINT,
  MOCK_ANSWER,
  NO_SOURCE_ANSWER,
  REFUSAL_SUGGESTIONS,
  TOO_VAGUE_ANSWER,
} from './chatPrompt.js'
import { ChatStateAnnotation, type ChatGraphState, type ChatGraphUpdate } from './chatState.js'

/** 引用重试会让 generate → cite 多跑一轮，上限留够但不给无限循环的机会 */
const RECURSION_LIMIT = 25

const validateNode = (state: ChatGraphState): ChatGraphUpdate => {
  if (state.request.question.trim().length < 2) {
    return { verdict: 'too_vague' }
  }
  return {}
}

/**
 * 装配上下文。
 *
 * 来源为空的情况在 routeAfterValidate 就分流到 refuse 了，这里只做拼装。
 * 不再额外加「相关度」提示：实测那句提示会被模型当成任务复述出来
 * （「用户问的是……属于对观点本身的追问」），跑题的兜底交给提示词第 6 条。
 */
const assembleNode = async (state: ChatGraphState): Promise<ChatGraphUpdate> => {
  return { messages: await buildChatMessages(state.request, null) }
}

const generateNode = async (state: ChatGraphState): Promise<ChatGraphUpdate> => {
  // 引用重试时重新拼一次消息，把提醒放在问题前面，而不是往历史里塞重复的系统提示
  const messages =
    state.attempt > 0
      ? await buildChatMessages(state.request, CITATION_RETRY_HINT)
      : state.messages

  try {
    const model = new ZhidaChatModel()
    const response = await model.invoke(messages)
    return { answer: textOf(response.content), mode: 'live' }
  } catch (error) {
    // 错误码写进 warnings 便于排障；错误消息来自 zhihuClient，本身不含密钥
    const detail = describeUpstreamError(error)
    return {
      upstreamError: detail,
      warnings: [`生成回答时上游出错（${detail}），已降级为只列来源。`],
    }
  }
}

/**
 * 抽取并校验引用。
 *
 * 模型可能编出本桌不存在的编号（例如 [s31]），这里一律按白名单剔除；
 * 一次不中给一次重试机会，再不行就如实标 grounded=false，不拿假引用糊过去。
 */
const citeNode = (state: ChatGraphState): ChatGraphUpdate => {
  if (state.upstreamError) {
    return {}
  }
  const citations = extractCitations(state.answer, state.request.seat.sources)
  if (citations.length > 0) {
    return { citations, grounded: true }
  }
  const nextAttempt = state.attempt + 1
  if (nextAttempt === 1) {
    return { attempt: nextAttempt, warnings: ['这次回答没写来源编号，正在重试一次。'] }
  }
  return {
    attempt: nextAttempt,
    grounded: false,
    warnings: ['回答里没有可核对到本桌来源的引用，请以来源原文为准。'],
  }
}

const fallbackNode = (state: ChatGraphState): ChatGraphUpdate => {
  const answer = buildFallbackAnswer(state.request)
  const citations = state.request.seat.sources.slice(0, 3).map(toCitation)
  return { answer, citations, grounded: citations.length > 0, mode: 'fallback' }
}

const refuseNode = (state: ChatGraphState): ChatGraphUpdate => {
  const tooVague = state.verdict === 'too_vague'
  const answer = tooVague ? TOO_VAGUE_ANSWER : NO_SOURCE_ANSWER
  return {
    answer,
    citations: [],
    grounded: false,
    mode: env.MOCK_MODE ? 'mock' : 'live',
    refusal: {
      reason: tooVague ? 'TOO_VAGUE' : 'NO_SOURCE',
      message: answer,
      suggestions: REFUSAL_SUGGESTIONS,
    },
  }
}

/** Mock 模式也要走一遍引用校验，保证前端在离线演示时看到的形状和线上一致 */
const mockNode = (state: ChatGraphState): ChatGraphUpdate => {
  const [first] = state.request.seat.sources
  const answer = first ? `${MOCK_ANSWER}（这条依据见 [${first.id}]）` : MOCK_ANSWER
  const citations = first ? [toCitation(first)] : []
  return { answer, citations, grounded: citations.length > 0, mode: 'mock' }
}

function routeAfterValidate(state: ChatGraphState): 'mock' | 'refuse' | 'assemble' {
  // 太短的问句和没有来源这两种情况，什么模式都别去调模型：一个字也答不出来
  if (state.verdict !== 'on_topic' || state.request.seat.sources.length === 0) {
    return 'refuse'
  }
  return env.MOCK_MODE ? 'mock' : 'assemble'
}

function routeAfterGenerate(state: ChatGraphState): 'fallback' | 'cite' {
  return state.upstreamError ? 'fallback' : 'cite'
}

function routeAfterCite(state: ChatGraphState): 'generate' | typeof END {
  // 只有「第一次没写引用」才回 generate；重试过（attempt=1）就收手，避免死循环
  if (!state.upstreamError && state.citations.length === 0 && state.attempt === 1) {
    return 'generate'
  }
  return END
}

const workflow = new StateGraph(ChatStateAnnotation)
  .addNode('validate', validateNode)
  .addNode('mock', mockNode)
  .addNode('assemble', assembleNode)
  .addNode('generate', generateNode)
  .addNode('cite', citeNode)
  .addNode('fallback', fallbackNode)
  .addNode('refuse', refuseNode)
  .addEdge(START, 'validate')
  .addConditionalEdges('validate', routeAfterValidate)
  .addEdge('assemble', 'generate')
  .addConditionalEdges('generate', routeAfterGenerate)
  .addConditionalEdges('cite', routeAfterCite)
  .addEdge('mock', END)
  .addEdge('fallback', END)
  .addEdge('refuse', END)

let compiled: ReturnType<typeof compileGraph> | undefined

function compileGraph() {
  return workflow.compile()
}

function getGraph() {
  compiled ??= compileGraph()
  return compiled
}

/**
 * 跑一次看山对话。
 *
 * 入参来自 HTTP 层，这里再走一次 Zod（路由也可能被别的调用方直接复用）。
 * 抛出的 ZodError / AppError 交给路由层按现有约定翻译成 400 / 现有错误码。
 */
export async function runKanshanChat(input: unknown): Promise<KanshanChatReply> {
  const request = ChatRequestSchema.parse(input)
  const state = await getGraph().invoke({ request }, { recursionLimit: RECURSION_LIMIT })

  return {
    threadId: threadIdOf(request),
    answer: state.answer,
    citations: state.citations,
    grounded: state.grounded,
    mode: state.mode,
    warnings: state.warnings,
    refusal: state.refusal ?? undefined,
  }
}

/**
 * 从回答里抽出 [sN] 并只保留本桌真实存在的来源。
 *
 * 导出给测试用：引用白名单是「可追溯」这条产品底线的实现，别让它悄悄退化。
 */
export function extractCitations(answer: string, sources: ChatSource[]): ChatCitation[] {
  const allowed = new Map(sources.map((source) => [source.id, source]))
  const seen = new Set<string>()
  const citations: ChatCitation[] = []

  for (const match of answer.matchAll(/\[([a-zA-Z]\d{1,3})\]/g)) {
    const id = match[1]
    if (!id || seen.has(id)) {
      continue
    }
    const source = allowed.get(id)
    if (!source) {
      continue
    }
    seen.add(id)
    citations.push(toCitation(source))
  }
  return citations
}

function toCitation(source: ChatSource): ChatCitation {
  return { sourceId: source.id, title: source.title, url: source.url }
}

function threadIdOf(request: ChatRequest): string {
  const seed = `${request.topic}|${request.seat.viewpointId ?? request.seat.label}`
  return createHash('sha1').update(seed).digest('hex').slice(0, 16)
}

/** 只报错误码，不把上游返回体倒进响应 */
function describeUpstreamError(error: unknown): string {
  if (error instanceof AppError) {
    return error.code
  }
  return error instanceof Error ? error.name : 'UNKNOWN_ERROR'
}

/** 只取纯文本；多模态分段这里用不上 */
function textOf(content: unknown): string {
  if (typeof content === 'string') {
    return content
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : part && typeof part === 'object' && 'text' in part ? String(part.text) : ''))
      .join(' ')
  }
  return ''
}
