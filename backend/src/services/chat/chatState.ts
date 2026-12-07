import { Annotation } from '@langchain/langgraph'
import type { BaseMessage } from '@langchain/core/messages'

import type { ChatCitation, ChatMode, ChatRefusal, ChatRequest, ChatVerdict } from '../../schemas/chat.js'

/** 覆盖式通道：后写覆盖先写，默认值保证节点在别的节点写之前也能安全读 */
const replace = <T>(fallback: () => T) => ({
  reducer: (_previous: T, next: T) => next,
  default: fallback,
})

/**
 * 看山对话的图状态。
 *
 * `request` 没有默认值：它只由 `invoke` 的入参提供，任何节点都不该凭空造一份。
 * `messages` 与 `warnings` 用追加通道，方便重试时把提醒叠上去而不是覆盖原值。
 */
export const ChatStateAnnotation = Annotation.Root({
  /**
   * 入参只由 `invoke` 提供，不给默认值：通道构造时就会调用默认值工厂，
   * 给一个「必填」的默认实现反而会在建图阶段抛错。缺它时让 LangGraph 自己报空通道。
   */
  request: Annotation<ChatRequest>(),
  messages: Annotation<BaseMessage[]>({
    reducer: (previous, next) => [...previous, ...next],
    default: () => [],
  }),
  verdict: Annotation<ChatVerdict>(replace<ChatVerdict>(() => 'on_topic')),
  answer: Annotation<string>(replace<string>(() => '')),
  citations: Annotation<ChatCitation[]>(replace<ChatCitation[]>(() => [])),
  grounded: Annotation<boolean>(replace<boolean>(() => false)),
  attempt: Annotation<number>(replace<number>(() => 0)),
  mode: Annotation<ChatMode>(replace<ChatMode>(() => 'live')),
  warnings: Annotation<string[]>({
    reducer: (previous, next) => [...previous, ...next],
    default: () => [],
  }),
  /** 上游失败原因。有值就跳到 fallback 节点，不再尝试引用校验 */
  upstreamError: Annotation<string | null>(replace<string | null>(() => null)),
  /** 拒答信息由 refuse 节点一次写全，出图时直接透传，避免两处各算一遍 */
  refusal: Annotation<ChatRefusal | null>(replace<ChatRefusal | null>(() => null)),
})

export type ChatGraphState = typeof ChatStateAnnotation.State
export type ChatGraphUpdate = typeof ChatStateAnnotation.Update
