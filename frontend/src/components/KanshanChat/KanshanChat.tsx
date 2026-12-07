import { Fragment, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import type { KanshanSeatPayload } from '@/api/roundtable/chatApi'
import { Button } from '@/components/ui/Button/Button'
import { Input } from '@/components/ui/Input/Input'
import { KANSHAN_GIFS } from '@/constants/app'
import { useKanshanChat } from '@/hooks/useKanshanChat'
import styles from './KanshanChat.module.css'

interface KanshanChatProps {
  /** 议题原文，同时作为会话存储的键 */
  topic: string
  /** 当前这一席的观点与来源：会话、引用白名单都从这里来 */
  seat: KanshanSeatPayload
}

/** 起手式：点一下填进输入框，省得对着空输入框发呆 */
const SUGGESTIONS = ['这个观点的依据是什么？', '什么情况下不成立？', '还有别的看法吗？']

/**
 * 看山对话。
 *
 * 左栏的第二种功能：跟这一桌的看山聊两句。回复来自后端 LangGraph 图，
 * 只依据这一席的来源摘要作答，引用编号可以点开原文核对。
 */
export function KanshanChat({ topic, seat }: KanshanChatProps) {
  const { messages, pending, error, send, retry, clear } = useKanshanChat(topic, seat)
  const [draft, setDraft] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim() || pending) return
    send(draft)
    setDraft('')
    inputRef.current?.focus()
  }

  return (
    <div className={styles.chat}>
      <div className={styles.head}>
        <img
          className={styles.avatar}
          src={KANSHAN_GIFS[0]}
          alt=""
          width={200}
          height={200}
          loading="lazy"
          decoding="async"
        />
        <div className={styles.who}>
          <b>看山</b>
          <span>关于「{seat.label}」</span>
        </div>
        {messages.length > 0 ? (
          <button type="button" className={styles.clear} onClick={clear}>
            清空
          </button>
        ) : null}
      </div>

      <ol className={styles.messages} aria-live="polite" aria-label="对话记录">
        {/* 开场白就是看山的第一条消息，用户说的话接在下面 */}
        <li className={styles.line} data-role="kanshan">
          <img
            className={styles.lineAvatar}
            src={KANSHAN_GIFS[2]}
            alt=""
            width={200}
            height={200}
            loading="lazy"
            decoding="async"
          />
          <p className={styles.bubble}>想追问这个观点的哪一部分？</p>
        </li>

        {messages.map((message) => (
          <Fragment key={message.id}>
            <li className={styles.line} data-role={message.role}>
              {message.role === 'kanshan' ? (
                <img
                  className={styles.lineAvatar}
                  src={KANSHAN_GIFS[2]}
                  alt=""
                  width={200}
                  height={200}
                  loading="lazy"
                  decoding="async"
                />
              ) : null}
              <p className={styles.bubble}>{message.text}</p>
            </li>
            {message.citations && message.citations.length > 0 ? (
              <li className={styles.citationRow}>
                <span className={styles.citationLabel}>引用</span>
                {message.citations.map((citation) => (
                  <a
                    key={citation.sourceId}
                    className={styles.citation}
                    href={citation.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    [{citation.sourceId}] {citation.title || '来源'}
                  </a>
                ))}
              </li>
            ) : null}
          </Fragment>
        ))}

        {pending ? (
          <li className={styles.line} data-role="kanshan">
            <img
              className={styles.lineAvatar}
              src={KANSHAN_GIFS[2]}
              alt=""
              width={200}
              height={200}
              loading="lazy"
              decoding="async"
            />
            <p className={styles.thinking} role="status">
              看山正在想…
            </p>
          </li>
        ) : null}

        {error ? (
          <li className={styles.errorRow} role="alert">
            <span>{error}</span>
            <button type="button" className={styles.retry} onClick={retry}>
              再试一次
            </button>
          </li>
        ) : null}

        {messages.length === 0 && !pending ? (
          <li className={styles.chipsRow}>
            {SUGGESTIONS.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => {
                  setDraft(text)
                  inputRef.current?.focus()
                }}
              >
                {text}
              </button>
            ))}
          </li>
        ) : null}
      </ol>

      <form className={styles.composer} onSubmit={submit}>
        <label className={styles.srOnly} htmlFor="kanshan-input">
          写下追问
        </label>
        <Input
          id="kanshan-input"
          ref={inputRef}
          className={styles.input}
          value={draft}
          maxLength={300}
          autoComplete="off"
          placeholder={pending ? '看山正在想…' : '写下你的问题'}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" size="sm" className={styles.send} disabled={!draft.trim() || pending}>
          发送
        </Button>
      </form>

      <p className={styles.note}>
        回答由看山依据这一席的来源摘要生成，不是答主原话；引用编号可点开原文核对。
      </p>
    </div>
  )
}
