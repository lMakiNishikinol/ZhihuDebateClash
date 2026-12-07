import { ChatPromptTemplate } from '@langchain/core/prompts'
import type { BaseMessage } from '@langchain/core/messages'

import type { ChatRequest, ChatSource } from '../../schemas/chat.js'

/**
 * 看山的提示词。
 *
 * 注意：知乎直答会**忽略 system 角色**（实测：system 里写「只回复 PONG」仍然得到一段寒暄），
 * 所以人设、铁律、来源清单全部写进 user 消息里，不要拆成 system + user 两段。
 * 同理，历史对话也压平成文本，不依赖 assistant 角色是否被识别。
 *
 * 铁律对应产品硬约束：只依据给定来源、摘要不等于原话、可追溯、不编造。
 */
export const KANSHAN_USER_TEMPLATE = `你叫「看山」，在「交锋」这张知乎观点圆桌上代表一个观点，正在回答用户对它的追问。

要求：
1. 只依据下面「可用来源」里的内容说话。来源里没有的，就说没有，不要自己补。
2. 回答里必须至少标注一个来源编号 [s1]、[s2]，编号只能用下面出现过的；不要自己造链接、标题或答主。
3. 摘要不是原话。说「这条摘要提到」，不要说「答主认为」。
4. 涉及具体数字、时间、人名而摘要里没有的，直接说不确定。
5. 中文回答，2 到 4 句。不分点、不加标题、不复述整段。
6. 如果问题明显和这个观点无关，用一句话说清，并建议换个问法。

议题：{topic}
你代表的观点：{label}
观点概括：{summary}

可用来源：
{context}

此前对话：
{history}

用户现在问：{question}
{hint}`

export const KANSHAN_CHAT_PROMPT = ChatPromptTemplate.fromMessages([
  ['human', KANSHAN_USER_TEMPLATE],
])

/**
 * 把来源渲染成带编号的清单。
 *
 * 编号必须与后端白名单一致（s1、s2……），所以这里直接用 source.id，
 * 不要另行编号，否则 cite 节点会全部判为无效引用。
 */
export function formatSourceContext(sources: ChatSource[], excerptLimit = 220): string {
  return sources
    .map((source) => {
      const excerpt =
        source.excerpt.length > excerptLimit
          ? `${source.excerpt.slice(0, excerptLimit)}…`
          : source.excerpt
      return `[${source.id}] ${source.title || '（无标题来源）'} —— ${excerpt}`
    })
    .join('\n')
}

/** 子观点只带标签与要点，用来回答「还有哪些理由」这类追问 */
function formatSubViewpoints(request: ChatRequest): string {
  const subs = request.seat.subViewpoints ?? []
  if (subs.length === 0) {
    return ''
  }
  const lines = subs.slice(0, 6).map((sub) => {
    const extra = [...(sub.conditions ?? []), ...(sub.risks ?? [])].slice(0, 3).join('；')
    return `- ${sub.label}${sub.summary ? `：${sub.summary}` : ''}${extra ? `（${extra}）` : ''}`
  })
  return `\n这个观点下的具体理由：\n${lines.join('\n')}`
}

/** 历史压平成文本：一问一答各一行，最多 6 轮 */
function formatHistory(request: ChatRequest): string {
  if (request.history.length === 0) {
    return '（这是第一次对话）'
  }
  return request.history
    .map((turn) => `${turn.role === 'user' ? '用户' : '看山'}：${turn.text}`)
    .join('\n')
}

/**
 * 拼出这一轮发给模型的完整消息。
 *
 * `hint` 为 null 时模板变量填空字符串，避免模板里露出 {hint} 占位符。
 */
export function buildChatMessages(request: ChatRequest, hint: string | null): Promise<BaseMessage[]> {
  const context = `${formatSourceContext(request.seat.sources)}${formatSubViewpoints(request)}`
  return KANSHAN_CHAT_PROMPT.formatMessages({
    topic: request.topic,
    label: request.seat.label,
    summary: request.seat.summary || '（暂无概括）',
    context,
    history: formatHistory(request),
    question: request.question,
    hint: hint ? `\n补充要求：${hint}` : '',
  })
}

/** 引用重试时追加的提醒，逼模型把编号写出来 */
export const CITATION_RETRY_HINT =
  '上一次回答没有写出 [sN] 形式的来源编号。请在这次回答里对每个说法标注对应来源编号。'

/** 无来源时用的固定话术：宁可少说，也不编 */
export const NO_SOURCE_ANSWER =
  '这一桌还没有可核对的来源，我说不出有依据的回答。可以先回到观点档案看原文，或者换个有来源的观点再问。'

export const TOO_VAGUE_ANSWER =
  '能再说具体一点吗？比如问「这条观点的依据是什么」，或者「什么情况下它不成立」。'

export const REFUSAL_SUGGESTIONS = ['这个观点的依据是什么？', '什么情况下不成立？', '还有别的看法吗？']

/** 上游模型不可用时的兜底：只把来源摆出来，不假装分析过 */
export function buildFallbackAnswer(request: ChatRequest): string {
  const top = request.seat.sources.slice(0, 3)
  if (top.length === 0) {
    return NO_SOURCE_ANSWER
  }
  const list = top.map((source) => `[${source.id}] ${source.title || '来源'}`).join('；')
  return `这会儿没能生成回答。先把这一桌的原始来源放在这里，你可以直接点开核对：${list}。`
}

export const MOCK_ANSWER =
  '（离线演示）这条观点的依据主要来自上面几条来源摘要；要判断它是否成立，建议点开原文核对上下文。'
