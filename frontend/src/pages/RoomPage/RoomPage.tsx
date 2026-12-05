import { NavLink, useParams } from 'react-router'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { Compass } from '@/components/Compass/Compass'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { SourceList } from '@/components/SourceList/SourceList'
import { StageScene } from '@/components/StageScene/StageScene'
import { WarningBanner } from '@/components/WarningBanner/WarningBanner'
import { Button } from '@/components/ui/Button/Button'
import { APP_NAME } from '@/constants/app'
import { usePointerParallax } from '@/hooks/usePointerParallax'
import { useRoomQuery, useRoomSeats, useRoomView } from '@/hooks/useRoomView'
import { useRoomAnalysis } from '@/hooks/useRoomAnalysis'
import { useRoomPanels } from '@/hooks/useRoomPanels'

import { analysisModeToOrigin } from '@/utils/dataOrigin'
import styles from './RoomPage.module.css'

/**
 * 圆桌房间，照原型「圆桌递进交互」：
 * 顶栏（← 大厅 / 交锋 / 侧栏开关）→ 层级行（上一级 / 议题 / 第 N 层）
 * → 左「观点档案」+ 中舞台 + 右「讨论导航」。
 *
 * 拆成四块，各自独立可测：
 * - `useRoomAnalysis`：取数、层级解析、错误状态机；
 * - `useRoomPanels`：左右栏开合与右栏 tab 这类纯 UI 状态；
 * - `StageScene`：吊灯、丁达尔光束、桌面、看山座位；
 * - `Compass`：观点罗盘。
 */
export function RoomPage() {
  const { topicId, viewpointId } = useParams()
  const query = useRoomQuery(topicId)

  const view = useRoomView()
  const { mode, depth, focus, archiveViewpoint, errorCopy, progressView, submitQuery, cancel } =
    useRoomAnalysis(query, viewpointId)
  const seats = useRoomSeats(focus, view?.viewpoints)

  const panels = useRoomPanels()
  const parallax = usePointerParallax()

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
          <Button variant="ghost" size="sm" onClick={panels.toggleArchive}>
            {panels.showArchive ? '收起档案' : '观点档案'}
          </Button>
          <Button variant="ghost" size="sm" onClick={panels.toggleNav}>
            {panels.showNav ? '收起导航' : '讨论导航'}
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
          origin={view ? analysisModeToOrigin(view.mode) : null}
          notice={view?.mode === 'mock' ? '演示模式：固定示例数据' : null}
        />
      </div>

      {mode === 'loading' ? (
        <AnalysisLoading
          query={query}
          stageLabel={undefined}
          progress={progressView}
          onCancel={cancel}
        />
      ) : null}

      {mode === 'error' ? (
        <section className={styles.errorBox} role="alert">
          <h1 className={styles.stageTitle}>{query}</h1>
          <p className={styles.errorTitle}>{errorCopy.title}</p>
          {errorCopy.hint ? <p className={styles.note}>{errorCopy.hint}</p> : null}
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
          data-archive={panels.showArchive ? 'on' : 'off'}
          data-nav={panels.showNav ? 'on' : 'off'}
        >
          {panels.showArchive && archiveViewpoint ? (
            <aside className={styles.archive} aria-label="观点档案">
              <button
                className={styles.archiveClose}
                type="button"
                onClick={panels.toggleArchive}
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
                onClick={panels.toggleAsk}
                aria-expanded={panels.askOpen}
              >
                {panels.askOpen ? '收起询问' : '向这只看山询问'}
              </Button>
              {panels.askOpen ? (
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

          <StageScene
            containerRef={parallax.ref}
            query={query}
            seats={seats}
            basePath={`/topic/${encodeURIComponent(query)}`}
            focusId={focus ? viewpointId : undefined}
            depth={depth}
            onOpenArchive={
              panels.showArchive
                ? undefined
                : () => {
                    panels.toggleArchive()
                  }
            }
          />

          {panels.showNav ? (
            <aside className={styles.nav} aria-label="讨论导航">
              <button
                className={styles.archiveClose}
                type="button"
                onClick={panels.toggleNav}
                aria-label="收起讨论导航"
              >
                ×
              </button>
              <div className={styles.navTabs} role="tablist" aria-label="导航方式">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panels.navTab === 'compass'}
                  className={styles.navTab}
                  onClick={panels.selectCompass}
                >
                  观点罗盘
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panels.navTab === 'tree'}
                  className={styles.navTab}
                  onClick={panels.selectTree}
                >
                  子观点树
                </button>
              </div>

              {panels.navTab === 'compass' ? (
                <Compass stances={seats} />
              ) : (
                <ul className={styles.tree}>
                  {(view.viewpoints ?? []).map((viewpoint) => (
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
