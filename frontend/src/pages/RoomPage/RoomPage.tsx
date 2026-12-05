import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { SourceList } from '@/components/SourceList/SourceList'
import { WarningBanner } from '@/components/WarningBanner/WarningBanner'
import { Button } from '@/components/ui/Button/Button'
import { APP_NAME, KANSHAN_GIFS } from '@/constants/app'
import { useTopicAnalysis, useTopicStageLabel, useTopicStore } from '@/stores/topic/useTopicStore'
import { analysisModeToOrigin } from '@/utils/dataOrigin'
import { toErrorCopy, toPageState } from '@/utils/topicPageState'
import { toProgressView, toRoundtableView, type ViewpointView } from '@/utils/roundtableViewModel'
import styles from './RoomPage.module.css'

/** 依据三档：判断「能不能核对」，不是立场倾向。 */
type EvidenceTier = 'strong' | 'weak' | 'missing'

function evidenceOf(sourceCount: number): EvidenceTier {
  if (sourceCount >= 2) return 'strong'
  if (sourceCount === 1) return 'weak'
  return 'missing'
}

/**
 * 圆桌房间，照原型「圆桌递进交互」：
 * 顶栏（← 大厅 / 交锋 / 侧栏开关）→ 层级行（上一级 / 议题 / 第 N 层）
 * → 左「观点档案」+ 中舞台 + 右「讨论导航」。
 *
 * 座位、罗盘扇区、层级入口全部按真实数据算，不写死三个。
 */
export function RoomPage() {
  const { topicId, viewpointId } = useParams()

  const query = useMemo(() => {
    if (!topicId) return ''
    try {
      return decodeURIComponent(topicId).trim()
    } catch {
      return topicId.trim()
    }
  }, [topicId])

  const status = useTopicStore((state) => state.status)
  const progress = useTopicStore((state) => state.progress)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)
  const stageLabel = useTopicStageLabel()
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  const [showArchive, setShowArchive] = useState(true)
  const [showNav, setShowNav] = useState(true)
  const [navTab, setNavTab] = useState<'compass' | 'tree'>('compass')
  const [askOpen, setAskOpen] = useState(false)

  const requestedQuery = useRef<string | null>(null)
  useEffect(() => {
    if (!query) return
    const state = useTopicStore.getState()
    const alreadyShown = state.status === 'succeeded' && state.result?.topic.query === query
    const alreadyRunning = state.status === 'queued' || state.status === 'running'
    if (alreadyShown || alreadyRunning) return
    if (requestedQuery.current === query) return

    requestedQuery.current = query
    submitQuery(query)

    return () => {
      requestedQuery.current = null
      const latest = useTopicStore.getState()
      if (latest.status === 'queued' || latest.status === 'running') cancelAnalysis()
    }
  }, [query, submitQuery, cancelAnalysis])

  const page = toPageState({
    status,
    hasResult: Boolean(result),
    error,
    isLoadingRecommendations: false,
  })
  const mode = page.mode === 'entry' ? 'loading' : page.mode
  const view = result ? toRoundtableView(result) : undefined
  const progressView = toProgressView(progress)
  const errorCopy = toErrorCopy(error)

  // 第 1 层是后端的主观点；更深一层是某个观点下的子观点
  const viewpoints = view?.viewpoints ?? []
  const focus: ViewpointView | undefined = viewpointId
    ? viewpoints.find((item) => item.id === viewpointId)
    : undefined
  const depth = viewpointId ? (focus ? 2 : 1) : 1

  const archiveViewpoint = focus ?? viewpoints[0]
  const seats = focus
    ? focus.subViewpoints.map((sub) => ({
        id: sub.id,
        label: sub.label,
        bubble: sub.summary,
        sourceCount: sub.sources.length,
        childCount: 0,
      }))
    : viewpoints.map((viewpoint) => ({
        id: viewpoint.id,
        label: viewpoint.label,
        bubble: viewpoint.headline,
        sourceCount: viewpoint.sourceCount,
        childCount: viewpoint.subViewpoints.length,
      }))

  return (
    <div className={styles.room}>
      <header className={styles.topbar}>
        <NavLink className={styles.back} to="/">
          ← 大厅
        </NavLink>
        <nav className={styles.roomNav} aria-label="主导航">
          <NavLink className={styles.crumbLink} to="/ask">
            提问
          </NavLink>
        </nav>
        <span className={styles.roomBrand}>
          {APP_NAME}
          <small>ROUND TABLE</small>
        </span>
        <div className={styles.toggles}>
          <Button variant="ghost" size="sm" onClick={() => setShowArchive((value) => !value)}>
            {showArchive ? '收起档案' : '观点档案'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setShowNav((value) => !value)}>
            {showNav ? '收起导航' : '讨论导航'}
          </Button>
        </div>
      </header>

      <div className={styles.crumbs}>
        <NavLink className={styles.crumbLink} to="/">
          上一级
        </NavLink>
        <span className={styles.crumbSep} aria-hidden="true">
          /
        </span>
        <span className={styles.crumbCurrent}>议题</span>
        <span className={styles.layer}>第 {depth} 层</span>
        <DataSourceBadge
          origin={analysisModeToOrigin(view?.mode)}
          notice={view?.mode === 'mock' ? '演示模式：固定示例数据' : null}
        />
      </div>

      {mode === 'loading' ? (
        <AnalysisLoading
          query={query}
          stageLabel={stageLabel}
          progress={progressView}
          onCancel={cancelAnalysis}
        />
      ) : null}

      {mode === 'error' ? (
        <section className={styles.errorBox} role="alert">
          <h1 className={styles.stageTitle}>{query}</h1>
          <p className={styles.errorTitle}>{errorCopy.title}</p>
          {errorCopy.hint ? <p className={styles.note}>{errorCopy.hint}</p> : null}
          <p className={styles.note}>服务端说明：{error?.message ?? '没有返回更多信息'}</p>
          <div className={styles.errorActions}>
            <Button
              onClick={() => {
                submitQuery(query)
              }}
            >
              重新提交
            </Button>
            <Button asChild variant="outline">
              <NavLink to="/">回到大厅</NavLink>
            </Button>
          </div>
        </section>
      ) : null}

      {mode === 'overview' && view ? (
        <div
          className={styles.layout}
          data-archive={showArchive ? 'on' : 'off'}
          data-nav={showNav ? 'on' : 'off'}
        >
          {showArchive && archiveViewpoint ? (
            <aside className={styles.archive} aria-label="观点档案">
              <button
                className={styles.archiveClose}
                type="button"
                onClick={() => setShowArchive(false)}
                aria-label="收起观点档案"
              >
                ×
              </button>
              <p className={styles.archiveLayer}>
                第 {depth} 层 / {focus ? '子观点' : '主观点'}
              </p>
              <h2 className={styles.archiveTitle}>{archiveViewpoint.headline}</h2>
              <p className={styles.archiveBody}>{archiveViewpoint.summary}</p>

              <dl className={styles.speaker}>
                <dt>讲述者</dt>
                <dd>{archiveViewpoint.label}</dd>
              </dl>

              <div className={styles.archiveSection}>
                <h3 className={styles.archiveSectionTitle}>原文与上下文</h3>
                <SourceList
                  sources={archiveViewpoint.subViewpoints
                    .flatMap((sub) => [...sub.sources, ...sub.arguments.flatMap((a) => a.sources)])
                    .filter(
                      (source, index, all) => all.findIndex((s) => s.id === source.id) === index,
                    )}
                  emptyHint="这条归还没有可核查的来源，不能当作事实。"
                />
              </div>

              {!focus && archiveViewpoint.subViewpoints.length > 0 ? (
                <Button asChild variant="outline" className={styles.archiveAction}>
                  <NavLink to={`/topic/${encodeURIComponent(query)}/${archiveViewpoint.id}`}>
                    进入这个观点的下一层 →
                  </NavLink>
                </Button>
              ) : null}
              {focus ? (
                <Button asChild variant="outline" className={styles.archiveAction}>
                  <NavLink to={`/topic/${encodeURIComponent(query)}`}>← 回到主观点</NavLink>
                </Button>
              ) : null}

              <Button
                className={styles.askButton}
                onClick={() => {
                  setAskOpen((open) => !open)
                }}
                aria-expanded={askOpen}
              >
                {askOpen ? '收起询问' : '向这只看山询问'}
              </Button>
              {askOpen ? (
                <div className={styles.askPanel} role="status">
                  <p>
                    这里会是和「{archiveViewpoint.label}
                    」的对话。模型接口还没接，所以现在只有这句说明。
                  </p>
                </div>
              ) : null}
              <p className={styles.archiveNote}>对话为演示，未接入模型。</p>
            </aside>
          ) : null}

          <section className={styles.stage} aria-labelledby="stage-title">
            <span className={styles.lamp} aria-hidden="true">
              <i className={styles.lampCord} />
              <i className={styles.lampShade} />
              <i className={styles.lampBulb} />
              <i className={styles.lampCone} />
            </span>
            <p className={styles.stageEyebrow}>这一桌正在讨论</p>
            <h1 className={styles.stageTitle} id="stage-title">
              {query}
            </h1>
            <p className={styles.stageHint}>点击看山了解观点；有子观点时可以展开继续向下探索。</p>

            <ul className={styles.seats} data-count={Math.min(seats.length, 6)}>
              {seats.slice(0, 6).map((seat, index) => (
                <li className={styles.seat} key={seat.id}>
                  <p className={styles.bubble} data-evidence={evidenceOf(seat.sourceCount)}>
                    <span className={styles.bubbleTag}>
                      {focus ? '这个观点下的说法' : '这一桌的主观点'}
                    </span>
                    {seat.bubble}
                  </p>
                  <NavLink
                    className={styles.dog}
                    to={
                      focus
                        ? `/topic/${encodeURIComponent(query)}/${viewpointId}`
                        : `/topic/${encodeURIComponent(query)}/${seat.id}`
                    }
                    aria-label={`选择观点：${seat.label}`}
                  >
                    <img
                      className={styles.dogImg}
                      src={KANSHAN_GIFS[index % KANSHAN_GIFS.length]}
                      alt=""
                      width={200}
                      height={200}
                      loading="lazy"
                      decoding="async"
                    />
                    <span className={styles.dogName}>{seat.label}</span>
                  </NavLink>
                  {seat.childCount > 0 ? (
                    <NavLink
                      className={styles.expand}
                      to={`/topic/${encodeURIComponent(query)}/${seat.id}`}
                    >
                      展开 {seat.childCount} 个子观点 ↓
                    </NavLink>
                  ) : null}
                </li>
              ))}
            </ul>

            {seats.length === 0 ? (
              <p className={styles.note}>这次没有整理出观点，可以返回大厅换一个议题。</p>
            ) : null}

            <span className={styles.table} aria-hidden="true" />
            <span className={styles.floor} aria-hidden="true" />

            <p className={styles.floorLine}>把不同的想法，放在同一张桌上。</p>
          </section>

          {showNav ? (
            <aside className={styles.nav} aria-label="讨论导航">
              <button
                className={styles.archiveClose}
                type="button"
                onClick={() => setShowNav(false)}
                aria-label="收起讨论导航"
              >
                ×
              </button>
              <div className={styles.navTabs} role="tablist" aria-label="导航方式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={navTab === 'compass'}
                  className={styles.navTab}
                  onClick={() => setNavTab('compass')}
                >
                  观点罗盘
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={navTab === 'tree'}
                  className={styles.navTab}
                  onClick={() => setNavTab('tree')}
                >
                  子观点树
                </button>
              </div>

              {navTab === 'compass' ? (
                <Compass stances={seats} />
              ) : (
                <ul className={styles.tree}>
                  {viewpoints.map((viewpoint) => (
                    <li key={viewpoint.id}>
                      <NavLink
                        className={styles.treeLink}
                        to={`/topic/${encodeURIComponent(query)}/${viewpoint.id}`}
                      >
                        {viewpoint.label}
                        <span>{viewpoint.subViewpoints.length} 个子观点</span>
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}

              <div className={styles.navList}>
                <h2 className={styles.navListTitle}>
                  当前桌的观点 <span>{seats.length}</span>
                </h2>
                <ul>
                  {seats.map((seat) => (
                    <li key={seat.id} className={styles.navItem}>
                      <span className={styles.navItemLabel}>{seat.label}</span>
                      <span className={styles.navItemMeta}>
                        {seat.childCount} 个子观点 · {seat.sourceCount} 条依据
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          ) : null}
        </div>
      ) : null}

      {mode === 'overview' && view ? <WarningBanner warnings={view.warnings} /> : null}
    </div>
  )
}

interface CompassSeat {
  id: string
  label: string
  sourceCount: number
}

/**
 * 观点罗盘。
 *
 * 外观照原型（同心环 + 扇区 + 中心议题 + 浅金选中 + 缩放），
 * 但扇区颜色由「依据条数」决定：>=2 绿、1 金、0 灰。原型的三色是
 * 支持/反驳/待核实，我们没有极性数据，所以不冒充。
 */
function Compass({ stances }: { stances: CompassSeat[] }) {
  const [zoom, setZoom] = useState(1)
  const total = Math.max(stances.length, 1)
  const radius = 78

  return (
    <div className={styles.compass}>
      <svg
        className={styles.compassSvg}
        viewBox="-100 -100 200 200"
        role="img"
        aria-label={`观点罗盘：${stances.length} 个观点，按依据条数着色`}
        style={{ transform: `scale(${zoom})` }}
      >
        {stances.map((stance, index) => {
          const start = (index / total) * Math.PI * 2 - Math.PI / 2
          const end = ((index + 1) / total) * Math.PI * 2 - Math.PI / 2
          const mid = (start + end) / 2
          const large = end - start > Math.PI ? 1 : 0
          const ring = radius - 18
          const arc = `M ${Math.cos(start) * 30} ${Math.sin(start) * 30} A 30 30 0 ${
            large
          } 1 ${Math.cos(end) * 30} ${Math.sin(end) * 30} L ${Math.cos(end) * ring} ${
            Math.sin(end) * ring
          } A ${ring} ${ring} 0 ${large} 0 ${Math.cos(start) * ring} ${Math.sin(start) * ring} Z`
          return (
            <g key={stance.id} data-evidence={evidenceOf(stance.sourceCount)}>
              <path d={arc} fill="var(--evidence)" opacity={0.85} />
              <title>{`${stance.label}：${stance.sourceCount} 条依据`}</title>
              <text
                x={Math.cos(mid) * 54}
                y={Math.sin(mid) * 54}
                fill="var(--room-bg)"
                fontSize={7}
                textAnchor="middle"
              >
                {stance.label.slice(0, 4)}
              </text>
            </g>
          )
        })}
        <circle r={26} fill="var(--room-panel-2)" stroke="var(--room-line)" />
        <text y={4} fill="var(--room-ink-soft)" fontSize={8} textAnchor="middle">
          议题
        </text>
      </svg>

      <div className={styles.compassControls}>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
          aria-label="缩小"
        >
          −
        </button>
        <button type="button" onClick={() => setZoom(1)} aria-label="重置缩放">
          重置
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
          aria-label="放大"
        >
          ＋
        </button>
      </div>

      <ul className={styles.legend}>
        <li>
          <i data-evidence="strong" /> 有依据（≥2 条来源）
        </li>
        <li>
          <i data-evidence="weak" /> 依据薄弱（1 条）
        </li>
        <li>
          <i data-evidence="missing" /> 待补充（0 条）
        </li>
      </ul>
      <p className={styles.legendNote}>本议题没有支持/反驳关系数据，扇区只表达可核对程度。</p>
    </div>
  )
}
