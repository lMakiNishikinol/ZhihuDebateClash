import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router'
import { APP_NAME } from '@/constants/app'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './LobbyPage.module.css'

/** 首屏推荐一次取几条，与后端 limit 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 6

/**
 * 大厅长廊，照原型「走进观点的大厅」：暗色墙板 + 红毯过道，一张桌子一个议题，
 * 顺着地毯往下滚，点桌子推近进入房间。
 *
 * 桌子数量等于接口实际返回的条数——不多不少，也不补假桌。
 */
export function LobbyPage() {
  const recommendations = useTopicStore((state) => state.recommendations)
  const isLoading = useTopicStore((state) => state.isLoadingRecommendations)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)

  const requested = useRef(false)
  useEffect(() => {
    if (requested.current) return
    if (recommendations || isLoading) return
    requested.current = true
    void loadRecommendations(RECOMMENDATION_COUNT)
  }, [recommendations, isLoading, loadRecommendations])

  const tables = recommendations?.items ?? []

  return (
    <div className={styles.hall}>
      <header className={styles.topbar}>
        <div className={styles.brand}>
          <strong className={styles.brandName}>{APP_NAME}</strong>
          <span className={styles.brandSub}>
            ROUND TABLE
            <br />
            OF PERSPECTIVES
          </span>
        </div>

        <nav className={styles.nav} aria-label="主导航">
          <NavLink className={styles.navLink} to="/" end>
            探索大厅
          </NavLink>
          <NavLink className={styles.navLink} to="/ask">
            关于这个样例
          </NavLink>
        </nav>

        <span className={styles.tag}>
          <i aria-hidden="true" /> 提问入口
          <NavLink className={styles.tagLink} to="/ask">
            进入 ↗
          </NavLink>
        </span>
      </header>

      <div className={styles.corridor}>
        <section className={styles.intro} aria-labelledby="hall-title">
          <p className={styles.eyebrow}>THE DISCUSSION HALL</p>
          <h1 className={styles.title} id="hall-title">
            走进观点的大厅
          </h1>
          <p className={styles.lead}>顺着地毯往前走，每张圆桌都在讨论一个不同的问题。</p>
          <p className={styles.scrollHint}>
            向下探索 <span aria-hidden="true">↓</span>
          </p>
        </section>

        {isLoading && tables.length === 0 ? (
          <p className={styles.note}>正在把议题摆上桌面…</p>
        ) : null}

        {!isLoading && tables.length === 0 ? (
          <p className={styles.note}>
            接口暂时没有返回议题。可以直接从顶栏进入提问页，自己写一个问题。
          </p>
        ) : null}

        <ol className={styles.tables}>
          {tables.map((item, index) => (
            <li className={styles.tableItem} key={item.title}>
              <p className={styles.tableLabel}>TABLE {String(index + 1).padStart(2, '0')}</p>
              <h2 className={styles.tableTitle}>{item.title}</h2>
              <NavLink
                className={styles.tableLink}
                to={`/topic/${encodeURIComponent(item.title)}`}
                aria-label={`进入圆桌：${item.title}`}
              >
                <span className={styles.tableDisc} aria-hidden="true">
                  <span className={styles.tableDiscInner}>ROUND TABLE</span>
                </span>
                <span className={styles.tableEnter}>点击进入 ↗</span>
              </NavLink>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
