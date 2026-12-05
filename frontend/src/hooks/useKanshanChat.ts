import { useCallback, useRef, useState } from 'react'

export interface ChatMessage {
  id: string
  role: 'user' | 'kanshan'
  text: string
  at: number
}

/** 一桌最多留 60 条，够翻回去，也不会把 sessionStorage 塞爆 */
const MAX_MESSAGES = 60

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
 * 看山对话的会话级存储。
 *
 * 只存在 sessionStorage：同一个标签页里切层级、刷新都还在，关掉标签页就没了。
 * 换议题时由调用方用 `key` 重挂载，这里只读一次初始值，不在 effect 里 setState。
 * 回复目前没有生成（后端还没有对话接口），`send` 只负责记下用户说的话；
 * 等接口就绪时，在这里补一步 `role: 'kanshan'` 的回复即可，界面不用改。
 */
export function useKanshanChat(topic: string) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => readMessages(topic))
  const counter = useRef(0)

  const send = useCallback(
    (text: string) => {
      const trimmed = text.trim().slice(0, 300)
      if (!trimmed) return
      counter.current += 1
      const message: ChatMessage = {
        id: `${Date.now()}-${counter.current}`,
        role: 'user',
        text: trimmed,
        at: Date.now(),
      }
      setMessages((previous) => {
        const next = [...previous, message].slice(-MAX_MESSAGES)
        writeMessages(topic, next)
        return next
      })
    },
    [topic],
  )

  const clear = useCallback(() => {
    setMessages([])
    writeMessages(topic, [])
  }, [topic])

  return { messages, send, clear }
}
