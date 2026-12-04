import { useState } from 'react'
import { NavLink } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { Input } from '@/components/ui/Input/Input'
import { APP_NAME, APP_SUBTITLE } from '@/constants/app'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './AskPage.module.css'

/**
 * 提问页。原型大厅里没有输入框，所以把「提一个新议题」单独放在这一页，
 * 从大厅顶栏进入，不打断长廊。
 *
 * 提交同样是链接：站内导航禁用 `useNavigate`，输入非空时跳到 `/topic/<问题>`，
 * 由房间页发起真实分析。
 */
export function AskPage() {
  const [draft, setDraft] = useState('')
  const recommendations = useTopicStore((state) => state.recommendations)

  const trimmed = draft.trim()
  const target = trimmed ? `/topic/${encodeURIComponent(trimmed)}` : null

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <strong className={styles.brandName}>{APP_NAME}</strong>
          <span className={styles.brandSub}>{APP_SUBTITLE}</span>
        </div>
        <nav className={styles.nav} aria-label="主导航">
          <NavLink className={styles.navLink} to="/">
            探索大厅
          </NavLink>
          <NavLink className={styles.navLink} to="/ask">
            提问
          </NavLink>
        </nav>
      </header>

      <section className={styles.content}>
        <p className={styles.eyebrow}>ASK THE TABLE</p>
        <h1 className={styles.title}>把你想问的，放上圆桌</h1>
        <p className={styles.lead}>
          粘贴一个知乎问题链接，或直接写下争议性问题。我们会用它检索知乎内容，整理出立场、理由与依据。
        </p>

        <div className={styles.form}>
          <label className={styles.srOnly} htmlFor="question">
            争议性问题
          </label>
          <Input
            id="question"
            className={styles.input}
            value={draft}
            maxLength={300}
            autoComplete="off"
            placeholder="例如：大学毕业后，应该先考研吗？"
            onChange={(event) => setDraft(event.target.value)}
          />
          <Button asChild className={styles.submit} aria-disabled={target === null}>
            <NavLink
              to={target ?? '/ask'}
              aria-disabled={target === null}
              onClick={(event) => {
                if (target === null) event.preventDefault()
              }}
            >
              生成论证图
            </NavLink>
          </Button>
        </div>
        <p className={styles.note}>最多 300 字。分析要十来秒，进入房间后会显示进度。</p>

        {recommendations && recommendations.items.length > 0 ? (
          <div className={styles.candidates}>
            <h2 className={styles.candidatesTitle}>从这些议题开始</h2>
            <ul className={styles.candidateList}>
              {recommendations.items.map((item) => (
                <li key={item.title}>
                  <NavLink
                    className={styles.candidate}
                    to={`/topic/${encodeURIComponent(item.title)}`}
                  >
                    {item.title}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  )
}
