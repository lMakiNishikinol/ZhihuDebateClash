import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router'
import { KANSHAN_GIFS } from '@/constants/app'
import { Button } from '@/components/ui/Button/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { describeApiError } from '@/utils/apiErrorMessages'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './LobbyPage.module.css'

/** 首屏推荐一次取几条，与后端 limit 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 6

/** 桌上三只看山坐的位置：左、右、靠前（正对镜头的那只是空位）。 */
const SEATS = ['l', 'r', 'c'] as const

/**
 * 大厅长廊，照原型「走进观点的大厅」：暗绿墙板 + 红灯芯绒地毯，
 * 一张圆桌一个议题，看山围着桌子坐，桌心是 ROUND TABLE 的圈。
 *
 * 两处提问入口：长廊最上方一张空桌「说说你想问的」，以及右上角常驻的提问入口。
 * 桌子数量等于接口实际返回的条数，不补假桌；没有议题时就说没有。
 */
export function LobbyPage() {
  useDocumentTitle('走进观点的大厅')

  const recommendations = useTopicStore((state) => state.recommendations)
  const isLoading = useTopicStore((state) => state.isLoadingRecommendations)
  const recommendationsError = useTopicStore((state) => state.recommendationsError)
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
          <span className={styles.brandSub}>
            ROUND TABLE
            <small>OF PERSPECTIVES</small>
          </span>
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
        <span className={styles.wall} aria-hidden="true" />
        <span className={styles.floor} aria-hidden="true" />
        <span className={styles.glow} aria-hidden="true" />
        <span className={styles.beam} aria-hidden="true" />
        <span className={styles.dust} aria-hidden="true" />
        <span className={styles.carpet} aria-hidden="true" />
        <span className={styles.sconces} aria-hidden="true" />
        <span className={styles.grain} aria-hidden="true" />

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
          <div className={styles.skeleton} role="status" aria-live="polite">
            <span className={styles.skeletonNote}>正在把议题摆上桌面…</span>
            <span className={styles.skeletonRow} />
            <span className={styles.skeletonRow} data-offset="true" />
          </div>
        ) : null}

        {!isLoading && recommendationsError ? (
          <div className={styles.failure} role="alert">
            <p className={styles.failureTitle}>
              {describeApiError(recommendationsError.code).title}
            </p>
            <p className={styles.failureHint}>
              议题没取到，但长廊随时可以再走一遍，或者直接提一个问题。
            </p>
            <div className={styles.failureActions}>
              <Button
                type="button"
                size="sm"
                onClick={() => void loadRecommendations(RECOMMENDATION_COUNT)}
              >
                重新获取
              </Button>
              <Button asChild variant="outline" size="sm">
                <NavLink to="/ask">去提问</NavLink>
              </Button>
            </div>
          </div>
        ) : null}

        {!isLoading && tables.length === 0 && !recommendationsError ? (
          <p className={styles.note}>这次没有取到议题，可以从右上角提一个新问题。</p>
        ) : null}

        <p className={styles.counter} aria-hidden="true">
          <b>{String(tables.length).padStart(2, '0')}</b> / 圆桌
        </p>

        <ol className={styles.rows}>
          {/* 长廊顶端的第一张桌：空桌，点进去提问 */}
          <li className={styles.row} data-side="left">
            <NavLink className={styles.block} to="/ask" viewTransition>
              <span className={styles.tableMeta}>TABLE 00 / 提问</span>
              <span className={styles.tableTitle}>说说你想问的</span>
              <span className={styles.tableHint}>空桌 · 等你落座 ↗</span>
              <span className={styles.pendant} aria-hidden="true">
                <i className={styles.pendantCord} />
                <i className={styles.pendantShade} />
                <i className={styles.pendantCone} />
              </span>
              <span className={styles.tableTop}>
                {SEATS.slice(0, 2).map((seat, index) => (
                  <img
                    className={styles.dog}
                    data-seat={seat}
                    key={seat}
                    src={KANSHAN_GIFS[index % KANSHAN_GIFS.length]}
                    alt=""
                    width={200}
                    height={200}
                    loading="lazy"
                  />
                ))}
                <span className={styles.emptySeat} aria-hidden="true" />
              </span>
            </NavLink>
          </li>

          {tables.map((item, index) => (
            <li
              className={styles.row}
              key={item.title}
              data-side={index % 2 === 0 ? 'left' : 'right'}
            >
              <NavLink
                className={styles.block}
                to={`/topic/${encodeURIComponent(item.title)}`}
                viewTransition
                aria-label={`进入圆桌：${item.title}`}
              >
                <span className={styles.tableMeta}>TABLE {String(index + 1).padStart(2, '0')}</span>
                <h2 className={styles.tableTitle}>{item.title}</h2>
                <span className={styles.tableHint}>灯下圆桌 · 点击进入 ↗</span>
                <span className={styles.pendant} aria-hidden="true">
                  <i className={styles.pendantCord} />
                  <i className={styles.pendantShade} />
                  <i className={styles.pendantCone} />
                </span>
                <span className={styles.tableTop}>
                  {SEATS.map((seat, seatIndex) => (
                    <img
                      className={styles.dog}
                      data-seat={seat}
                      key={seat}
                      src={KANSHAN_GIFS[(index + seatIndex) % KANSHAN_GIFS.length]}
                      alt=""
                      width={200}
                      height={200}
                      loading="lazy"
                    />
                  ))}
                  <span className={styles.tableCenter} aria-hidden="true">
                    <span className={styles.tableRing} />
                    ROUND TABLE
                  </span>
                </span>
              </NavLink>
            </li>
          ))}
        </ol>

        <span className={styles.doorway} aria-hidden="true">
          <span className={styles.doorArch} />
          <span className={styles.doorSeam} />
          <span className={styles.doorLight} />
        </span>
      </div>
    </div>
  )
}
