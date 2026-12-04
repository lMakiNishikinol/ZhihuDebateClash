import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { Input } from '@/components/ui/Input/Input'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './HomePage.module.css'

/** 首屏推荐一次取几条，与后端 limit 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 4

/**
 * 首页，照 PM 原型的「首页（输入问题）」：标题 + 一句话说明 + 输入框 + 热榜争议问题。
 *
 * 输入框右侧的「生成论证图」是一个链接而不是提交按钮：站内导航禁用
 * `useNavigate`，用户敲完问题直接跳到 `/topic/<问题>`，由论证页发起真实分析。
 * 输入为空时它不可点击。
 */
export function HomePage() {
  const query = useTopicStore((state) => state.query)
  const setQuery = useTopicStore((state) => state.setQuery)
  const recommendations = useTopicStore((state) => state.recommendations)
  const isLoadingRecommendations = useTopicStore((state) => state.isLoadingRecommendations)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)

  const [draft, setDraft] = useState(query)

  // 推荐只拉一次；失败后不自动重试，避免请求循环。
  const requested = useRef(false)
  useEffect(() => {
    if (requested.current) return
    if (recommendations || isLoadingRecommendations) return
    requested.current = true
    void loadRecommendations(RECOMMENDATION_COUNT)
  }, [recommendations, isLoadingRecommendations, loadRecommendations])

  const trimmed = draft.trim()
  const target = trimmed ? `/topic/${encodeURIComponent(trimmed)}` : null

  return (
    <div className={styles.page}>
      <section className={styles.content}>
        <div className={styles.hero}>
          <h1 className={styles.title}>一个问题，看清所有交锋</h1>
          <p className={styles.lead}>
            把知乎上分散的回答整理成立场、论点与论据，每一条都能回到原回答。
          </p>
        </div>

        <div className={styles.searchRow}>
          <label className={styles.srOnly} htmlFor="q">
            争议问题
          </label>
          <Input
            id="q"
            className={styles.input}
            value={draft}
            maxLength={300}
            autoComplete="off"
            placeholder="粘贴知乎问题链接，或输入争议性问题"
            onChange={(event) => {
              setDraft(event.target.value)
              // 同步进 Store，论证页用它作为「换个问题」的初值
              setQuery(event.target.value)
            }}
          />
          <Button asChild className={styles.submit} aria-disabled={target === null}>
            <NavLink
              to={target ?? '/'}
              aria-disabled={target === null}
              onClick={(event) => {
                if (target === null) event.preventDefault()
              }}
            >
              生成论证图
            </NavLink>
          </Button>
        </div>

        <div className={styles.hotBlock}>
          <h2 className={styles.hotTitle}>热榜争议问题</h2>

          {isLoadingRecommendations && !recommendations ? (
            <p className={styles.note}>正在获取热门问题…</p>
          ) : (
            <ul className={styles.hotList}>
              {(recommendations?.items ?? []).map((item) => (
                <li key={item.title}>
                  <NavLink className={styles.row} to={`/topic/${encodeURIComponent(item.title)}`}>
                    <span className={styles.rowTitle}>{item.title}</span>
                    <span className={styles.rowMeta}>{item.reason}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          )}

          <p className={styles.note}>
            {recommendations
              ? `来源：${recommendations.mode === 'static' ? '后端备用议题（非实时）' : '知乎热榜'}`
              : '推荐接口暂时不可用，直接在输入框里写一个问题也可以开始。'}
          </p>
        </div>
      </section>
    </div>
  )
}
