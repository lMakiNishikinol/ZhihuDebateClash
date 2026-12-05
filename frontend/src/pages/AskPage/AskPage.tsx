import { useEffect, useRef, useState } from 'react'
import { NavLink, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { Input } from '@/components/ui/Input/Input'
import { APP_NAME } from '@/constants/app'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { recommendationModeToOrigin } from '@/utils/dataOrigin'
import styles from './AskPage.module.css'

/**
 * 提问页：长廊顶端那张空桌的「坐下之后」。
 *
 * 提交是链接：站内导航禁用 `useNavigate`，输入非空时跳到 `/topic/<问题>`，
 * 由房间页发起真实分析；空输入时按钮不可用，不弹提示。
 */
export function AskPage() {
  useDocumentTitle('提一个问题')

  const [params] = useSearchParams()
  // 从圆桌页「就这个话题再问一句」带过来的问题，先填进输入框，用户可以改
  const [draft, setDraft] = useState(() => params.get('q')?.slice(0, 300) ?? '')
  const recommendations = useTopicStore((state) => state.recommendations)
  const isLoading = useTopicStore((state) => state.isLoadingRecommendations)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)

  // 直接落到这一页时没有大厅的预取，这里补一次，候选议题才有内容
  const requested = useRef(false)
  useEffect(() => {
    if (requested.current) return
    if (recommendations || isLoading) return
    requested.current = true
    void loadRecommendations(6)
  }, [recommendations, isLoading, loadRecommendations])

  const trimmed = draft.trim()
  const target = trimmed ? `/topic/${encodeURIComponent(trimmed)}` : null
  // 真正的 <form>：输入框里按回车等于点提交，而不是只能去点按钮
  const submitLink = useRef<HTMLAnchorElement>(null)
  const onSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!target) return
    submitLink.current?.click()
  }

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <NavLink className={styles.brand} to="/">
          <strong className={styles.brandName}>{APP_NAME}</strong>
          <span className={styles.brandSub}>观点圆桌</span>
        </NavLink>
        <nav className={styles.nav} aria-label="主导航">
          <NavLink className={styles.navLink} to="/">
            探索大厅
          </NavLink>
          <NavLink className={styles.navLink} to="/ask">
            提问
          </NavLink>
        </nav>
      </header>

      <span className={styles.floor} aria-hidden="true" />
      <span className={styles.glow} aria-hidden="true" />
      <span className={styles.dust} aria-hidden="true" />

      <section className={styles.content}>
        <div className={styles.motif} aria-hidden="true">
          <span className={styles.motifPendant}>
            <i className={styles.motifCord} />
            <i className={styles.motifShade} />
            <i className={styles.motifCone} />
          </span>
          <span className={styles.motifTable} />
          <span className={styles.motifSeat} />
        </div>

        <h1 className={styles.title}>你想聊什么？</h1>
        <p className={styles.lead}>写一个问题，或粘贴知乎链接。</p>

        <form className={styles.form} onSubmit={onSubmit}>
          <label className={styles.srOnly} htmlFor="question">
            问题或知乎链接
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
              ref={submitLink}
              viewTransition
              to={target ?? '/ask'}
              aria-disabled={target === null}
              onClick={(event) => {
                if (target === null) event.preventDefault()
              }}
            >
              摆上圆桌
            </NavLink>
          </Button>
        </form>
        <p className={styles.count}>{trimmed.length} / 300</p>

        {recommendations && recommendations.items.length > 0 ? (
          <div className={styles.candidates}>
            <div className={styles.candidatesHeading}>
              <h2 className={styles.candidatesTitle}>也可以从这些问题开始</h2>
              <DataSourceBadge origin={recommendationModeToOrigin(recommendations.mode)} />
            </div>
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
