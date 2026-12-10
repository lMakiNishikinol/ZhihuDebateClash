import { useState } from 'react'
import { NavLink, useSearchParams } from 'react-router'
import { ArrowDown, Search, UserRound } from 'lucide-react'
import { getZhihuLoginUrl } from '@/api/auth'
import { KANSHAN_GIFS } from '@/constants/app'
import ParticleBackground from '@/components/ParticleBackground/ParticleBackground'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/Button/Button'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { describeApiError } from '@/utils/apiErrorMessages'
import { useAuthStore } from '@/stores/auth/useAuthStore'
import { useQuestionRecommendations, useTopicStore } from '@/stores/topic/useTopicStore'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { recommendationModeToOrigin } from '@/utils/dataOrigin'
import styles from './LobbyPage.module.css'

/** 首屏推荐一次取几条，与后端 limit 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 6

/** 桌上三只看山坐的位置：左、右、靠前（正对镜头的那只是空位）。 */
const SEATS = ['l', 'r', 'c'] as const

function ZhihuAccount() {
  const status = useAuthStore((state) => state.status)
  const user = useAuthStore((state) => state.user)
  const oauthAvailable = useAuthStore((state) => state.oauthAvailable)
  const errorCode = useAuthStore((state) => state.errorCode)
  const logout = useAuthStore((state) => state.logout)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  if (status === 'anonymous' && oauthAvailable) {
    return (
      <Button asChild variant="outline" size="sm" className={styles.accountButton}>
        <a href={getZhihuLoginUrl()}>登录知乎</a>
      </Button>
    )
  }

  if (!user) return null

  async function handleLogout() {
    setIsLoggingOut(true)
    await logout()
    setIsLoggingOut(false)
  }

  return (
    <div className={styles.account}>
      <Avatar size="sm" aria-hidden="true">
        <AvatarImage src={user.avatar_path} alt="" />
        <AvatarFallback>
          <UserRound size={14} />
        </AvatarFallback>
      </Avatar>
      <span className={styles.nickname} title={user.fullname}>
        {user.fullname}
      </span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className={styles.accountButton}
        aria-label="退出知乎登录"
        disabled={isLoggingOut}
        onClick={() => void handleLogout()}
      >
        退出
      </Button>
      {errorCode && !isLoggingOut ? (
        <span className={styles.logoutError} role="status">
          退出失败，请重试。
        </span>
      ) : null}
    </div>
  )
}

/**
 * 大厅长廊，照原型「走进观点的大厅」：暗绿墙板 + 红灯芯绒地毯，
 * 一张圆桌一个议题，看山围着桌子坐，桌心是 ROUND TABLE 的圈。
 *
 * 两处提问入口：长廊最上方一张空桌「带个问题来」，以及右上角常驻的提问入口。
 * 桌子数量等于接口实际返回的条数，不补假桌；没有议题时就说没有。
 */
export function LobbyPage() {
  useDocumentTitle('走进观点的大厅')

  const [searchParams] = useSearchParams()
  const recommendations = useQuestionRecommendations(RECOMMENDATION_COUNT)
  const isLoading = useTopicStore((state) => state.isLoadingRecommendations)
  const recommendationsError = useTopicStore((state) => state.recommendationsError)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)

  const tables = recommendations?.items ?? []

  return (
    <div className={styles.hall}>
      <header className={styles.topbar}>
        <NavLink className={styles.brand} to="/">
          <strong className={styles.brandName}>交锋</strong>
          <span className={styles.brandSub}>观点圆桌</span>
        </NavLink>

        <nav className={styles.nav} aria-label="主导航">
          <NavLink className={styles.navLink} to="/" end>
            探索大厅
          </NavLink>
        </nav>

        <div className={styles.actions}>
          <NavLink className={styles.search} to="/ask" aria-label="提一个问题">
            <Search aria-hidden="true" size={15} />
            <span>提一个问题</span>
          </NavLink>
          <ZhihuAccount />
        </div>
      </header>

      <div className={styles.corridor}>
        <span className={styles.wall} aria-hidden="true" />
        <span className={styles.floor} aria-hidden="true" />
        <span className={styles.glow} aria-hidden="true" />
        <span className={styles.beam} aria-hidden="true" />
        <span className={styles.dust} aria-hidden="true" />
        <span className={styles.carpet} aria-hidden="true" />
        <span className={styles.sconces} aria-hidden="true" />
        <ParticleBackground />
        <span className={styles.grain} aria-hidden="true" />

        <section className={styles.intro} aria-labelledby="hall-title">
          <h1 className={styles.title} id="hall-title">
            走进观点的大厅
          </h1>
          <p className={styles.lead}>与不同的观点相碰撞</p>
          {searchParams.get('oauth') === 'error' ? (
            <p className={styles.oauthNotice} role="status">
              知乎授权未完成，可以继续浏览推荐议题。
            </p>
          ) : null}
          <p className={styles.scrollHint}>
            沿长廊看 <ArrowDown aria-hidden="true" size={14} />
          </p>
        </section>

        {isLoading && tables.length === 0 ? (
          <div className={styles.skeleton} role="status" aria-live="polite">
            <span className={styles.skeletonNote}>正在加载议题…</span>
            <span className={styles.skeletonRow} />
            <span className={styles.skeletonRow} data-offset="true" />
          </div>
        ) : null}

        {!isLoading && recommendationsError ? (
          <div className={styles.failure} role="alert">
            <p className={styles.failureTitle}>
              {describeApiError(recommendationsError.code).title}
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

        {recommendations && tables.length > 0 ? (
          <div className={styles.counter}>
            <p>
              <b>{tables.length}</b> 个议题
            </p>
            <div className={styles.counterDetails}>
              {recommendations.personalized ? <p>按近期收藏排序</p> : null}
              {recommendations.fallbackReason === 'no_recent_favorites' ? (
                <p>暂无近期收藏，展示知乎热榜</p>
              ) : null}
              <DataSourceBadge origin={recommendationModeToOrigin(recommendations.mode)} />
            </div>
          </div>
        ) : null}

        <ol className={styles.rows}>
          {/* 长廊顶端的第一张桌：空桌，点进去提问 */}
          <li className={styles.row} data-side="left">
            <NavLink className={styles.block} to="/ask" viewTransition>
              <span className={styles.tableMeta}>空桌</span>
              <span className={styles.tableTitle}>带个问题来</span>
              <span className={styles.tableHint}>提一个问题</span>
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
                <span className={styles.tableMeta}>第 {String(index + 1).padStart(2, '0')} 桌</span>
                <h2 className={styles.tableTitle}>{item.title}</h2>
                <span className={styles.tableHint}>入座</span>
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
                    交锋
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
