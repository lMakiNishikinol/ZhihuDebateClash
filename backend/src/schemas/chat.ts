import { z } from 'zod'

/**
 * 看山对话的请求契约。
 *
 * 服务端不保存会话：前端把这一桌的观点、来源和最近几轮对话一起带上来，
 * 后端按无状态方式跑一次 LangGraph。这样云托管实例被回收也不会「失忆」。
 */

const ChatSourceInputSchema = z.object({
  id: z.string().trim().min(1).max(32),
  title: z.string().trim().max(200),
  url: z.string().url(),
  excerpt: z.string().max(1200),
})

const ChatSubViewpointInputSchema = z.object({
  label: z.string().trim().max(120),
  summary: z.string().max(600).optional(),
  conditions: z.array(z.string().max(300)).max(8).optional(),
  risks: z.array(z.string().max(300)).max(8).optional(),
})

const ChatSeatInputSchema = z.object({
  viewpointId: z.string().trim().max(64).optional(),
  label: z.string().trim().min(1).max(120),
  summary: z.string().max(2000),
  subViewpoints: z.array(ChatSubViewpointInputSchema).max(12).optional(),
  sources: z.array(ChatSourceInputSchema).max(30),
})

const ChatTurnInputSchema = z.object({
  role: z.enum(['user', 'kanshan']),
  text: z.string().trim().min(1).max(600),
})

export const ChatRequestSchema = z
  .object({
    topic: z.string().trim().min(1).max(300),
    question: z.string().trim().min(1).max(300),
    seat: ChatSeatInputSchema,
    history: z.array(ChatTurnInputSchema).max(16).optional(),
  })
  .transform(({ topic, question, seat, history }) => ({
    topic,
    question,
    seat: { ...seat, sources: pickEvidenceSources(seat.sources) },
    history: (history ?? []).slice(-MAX_HISTORY_TURNS),
  }))

/** 一次最多带 12 个来源进 prompt：再多只会挤占上下文，不会提高可追溯性 */
const MAX_EVIDENCE_SOURCES = 12
/** 最多回放 6 轮历史（一问一答算两条） */
const MAX_HISTORY_TURNS = 12

export const ChatSourceSchema = ChatSourceInputSchema
export const ChatSeatSchema = ChatSeatInputSchema
export const ChatTurnSchema = ChatTurnInputSchema

export type ChatSource = z.infer<typeof ChatSourceInputSchema>
export type ChatSubViewpoint = z.infer<typeof ChatSubViewpointInputSchema>
export type ChatSeat = z.infer<typeof ChatSeatInputSchema>
export type ChatTurn = z.infer<typeof ChatTurnInputSchema>
export type ChatRequest = z.infer<typeof ChatRequestSchema>

/** 引用：answer 里出现过的 [sN] 中，确认在本桌白名单内的那些 */
export interface ChatCitation {
  sourceId: string
  title: string
  url: string
}

/** on_topic 之外的都走固定话术，不花一次模型往返 */
export type ChatVerdict = 'on_topic' | 'too_vague'

export type ChatMode = 'mock' | 'live' | 'fallback'

export interface ChatRefusal {
  reason: 'NO_SOURCE' | 'TOO_VAGUE'
  message: string
  suggestions: string[]
}

export interface KanshanChatReply {
  /** 会话标识。当前服务端无状态，仅用于前端区分同桌对话与将来接持久化 */
  threadId: string
  answer: string
  citations: ChatCitation[]
  /** 回答里是否有至少一条可核对的来源引用 */
  grounded: boolean
  mode: ChatMode
  warnings: string[]
  refusal?: ChatRefusal
}

/**
 * 挑出真正要进 prompt 的来源。
 *
 * 优先保留 url 唯一的前 N 条；摘要过长的截断，避免单条把上下文吃满。
 */
function pickEvidenceSources(sources: ChatSource[]): ChatSource[] {
  const seen = new Set<string>()
  const picked: ChatSource[] = []
  for (const source of sources) {
    if (seen.has(source.url)) {
      continue
    }
    seen.add(source.url)
    picked.push({ ...source, excerpt: source.excerpt.replace(/\s+/g, ' ').trim() })
    if (picked.length >= MAX_EVIDENCE_SOURCES) {
      break
    }
  }
  return picked
}
