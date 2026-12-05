import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router'
import { KANSHAN_GIFS } from '@/constants/app'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './LobbyPage.module.css'

/** 首屏推荐一次取几条，与后端 limit 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 6

/**
 * 大厅长廊，照原型「走进观点的大厅」：暗色墙板 + 红毯过道，一张桌子一个议题。
 *
 * 两处提问入口：长廊最上方一张空桌「说说你想问的」，以及右上角常驻搜索栏。
 * 桌子数量等于接口实际返回的条数，不补假桌。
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
        <NavLink className={styles.brand} to="/">
          <strong className={styles.brandName}>交锋</strong>
          <span className={styles.brandSub}>圆桌</span>
        </NavLink>

        <nav className={styles.nav} aria-label="主导航">
          <NavLink className={styles.navLink} to="/" end>
            探索大厅
          </NavLink>
        </nav>

        <NavLink className={styles.search} to="/ask">
          <span aria-hidden="true">⌕</span>
          <span>提一个问题</span>
        </NavLink>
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

        {/* 长廊顶端的第一张桌：空桌，点进去提问 */}
        <NavLink className={styles.askTable} to="/ask">
          <span className={styles.askDogs} aria-hidden="true">
            {KANSHAN_GIFS.slice(0, 2).map((src) => (
              <img key={src} src={src} alt="" width={200} height={200} loading="lazy" />
            ))}
          </span>
          <span className={styles.askSurface}>
            <span className={styles.askLabel}>空桌 · 等你落座</span>
            <span className={styles.askTitle}>说说你想问的</span>
          </span>
        </NavLink>

        {isLoading && tables.length === 0 ? (
          <p className={styles.note}>正在把议题摆上桌面…</p>
        ) : null}

        {!isLoading && tables.length === 0 ? (
          <p className={styles.note}>这次没有取到议题，可以从右上角提一个新问题。</p>
        ) : null}

        <ol className={styles.tables}>
          {tables.map((item, index) => (
            <li className={styles.tableItem} key={item.title}>
              <p className={styles.tableLabel}>第 {index + 1} 张桌</p>
              <h2 className={styles.tableTitle}>{item.title}</h2>
              <NavLink
                className={styles.tableLink}
                to={`/topic/${encodeURIComponent(item.title)}`}
                aria-label={`进入圆桌：${item.title}`}
              >
                <span className={styles.tableStage}>
                  <img
                    className={styles.tableDog}
                    data-seat="l"
                    src={KANSHAN_GIFS[index % KANSHAN_GIFS.length]}
                    alt=""
                    width={200}
                    height={200}
                    loading="lazy"
                  />
                  <img
                    className={styles.tableDog}
                    data-seat="c"
                    src={KANSHAN_GIFS[(index + 1) % KANSHAN_GIFS.length]}
                    alt=""
                    width={200}
                    height={200}
                    loading="lazy"
                  />
                  <img
                    className={styles.tableDog}
                    data-seat="r"
                    src={KANSHAN_GIFS[(index + 2) % KANSHAN_GIFS.length]}
                    alt=""
                    width={200}
                    height={200}
                    loading="lazy"
                  />
                  <span className={styles.tableTop} aria-hidden="true" />
                </span>
                <span className={styles.tableEnter}>点击进入</span>
              </NavLink>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
