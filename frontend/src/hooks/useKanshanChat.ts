import { useCallback, useRef, useState } from 'react'

import { ApiError } from '@/api/errors'
import {
  askKanshan,
  type KanshanChatReply,
  type KanshanCitation,
  type KanshanSeatPayload,
} from '@/api/roundtable/chatApi'
import { describeApiError } from '@/utils/apiErrorMessages'

export interface ChatMessage {
  id: string
  role: 'user' | 'kanshan'
  text: string
  at: number
  /** 看山的回答里可能带来源引用，渲染成可点开的原文链接 */
  citations?: KanshanCitation[]
}

/** 一桌最多留 60 条，够翻回去，也不会把 sessionStorage 塞爆 */
const MAX_MESSAGES = 60

/** 一次带 12 条历史（约 6 轮）上去，再多只增加延迟 */
const MAX_HISTORY_FOR_API = 12

const keyOf = (topic: string) => `kanshan-chat:${topic}`

function readMessages(topic: string): ChatMessage[] {
  try {
    const raw = window.sessionStorage.getItem(keyOf(topic))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is ChatMessage =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as ChatMessage).id === 'string' &&
        ((item as ChatMessage).role === 'user' || (item as ChatMessage).role === 'kanshan') &&
        typeof (item as ChatMessage).text === 'string',
    )
  } catch {
    return []
  }
}

function writeMessages(topic: string, messages: ChatMessage[]) {
  try {
    window.sessionStorage.setItem(keyOf(topic), JSON.stringify(messages))
  } catch {
    // 隐私模式或配额满：对话只活在这个组件里，不报错
  }
}

/**
 * 看山对话。
 *
 * 消息存在 sessionStorage（同一个标签页里切层级、刷新都在，关掉标签页就没了）；
 * 回复由后端 `POST /api/roundtables/chat` 的 LangGraph 生成，服务端不存会话，
 * 所以每次请求都把这一桌的来源和最近几轮对话一起带上去。
 */
export function useKanshanChat(topic: string, seat: KanshanSeatPayload) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => readMessages(topic))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const counter = useRef(0)
  const lastQuestion = useRef('')
  const inFlight = useRef(false)

  const nextId = useCallback(() => {
    counter.current += 1
    return `${Date.now()}-${counter.current}`
  }, [])

  const append = useCallback(
    (message: ChatMessage) => {
      setMessages((previous) => {
        const next = [...previous, message].slice(-MAX_MESSAGES)
        writeMessages(topic, next)
        return next
      })
    },
    [topic],
  )

  const requestReply = useCallback(
    async (question: string, history: ChatMessage[]) => {
      inFlight.current = true
      setPending(true)
      setError(null)
      try {
        const reply: KanshanChatReply = await askKanshan({
          topic,
          question,
          seat,
          history: history.slice(-MAX_HISTORY_FOR_API).map(({ role, text }) => ({ role, text })),
        })
        append({
          id: nextId(),
          role: 'kanshan',
          text: reply.answer,
          at: Date.now(),
          citations: reply.citations.length > 0 ? reply.citations : undefined,
        })
      } catch (cause) {
        const code = cause instanceof ApiError ? cause.code : 'UNKNOWN_ERROR'
        setError(describeApiError(code).description)
      } finally {
        inFlight.current = false
        setPending(false)
      }
    },
    [append, nextId, seat, topic],
  )

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim().slice(0, 300)
      if (!trimmed || inFlight.current) return
      lastQuestion.current = trimmed
      // 历史取「发这条之前」的消息；当前问题单独作为 question 传，避免重复
      const history = messages
      append({ id: nextId(), role: 'user', text: trimmed, at: Date.now() })
      void requestReply(trimmed, history)
    },
    [append, messages, nextId, requestReply],
  )

  /** 失败后重问同一句，不重复插入用户消息 */
  const retry = useCallback(() => {
    if (!lastQuestion.current || inFlight.current) return
    const history = messages.at(-1)?.role === 'user' ? messages.slice(0, -1) : messages
    void requestReply(lastQuestion.current, history)
  }, [messages, requestReply])

  const clear = useCallback(() => {
    setMessages([])
    setError(null)
    lastQuestion.current = ''
    writeMessages(topic, [])
  }, [topic])

  return { messages, pending, error, send, retry, clear }
}
