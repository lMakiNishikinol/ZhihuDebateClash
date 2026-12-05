import { useCallback, useMemo, useState } from 'react'
import { NavLink, useParams } from 'react-router'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { AppSteps } from '@/components/AppSteps/AppSteps'
import { DiscussionNav } from '@/components/DiscussionNav/DiscussionNav'
import { KanshanChat } from '@/components/KanshanChat/KanshanChat'
import { evidenceOf } from '@/utils/evidence'
import { SourceList } from '@/components/SourceList/SourceList'
import { StageScene } from '@/components/StageScene/StageScene'
import { Button } from '@/components/ui/Button/Button'
import { APP_NAME, KANSHAN_GIFS } from '@/constants/app'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { usePointerParallax } from '@/hooks/usePointerParallax'
import { useRoomQuery, useRoomSeats, useRoomView } from '@/hooks/useRoomView'
import { useRoomAnalysis } from '@/hooks/useRoomAnalysis'
import { useRoomPanels } from '@/hooks/useRoomPanels'
import { useTopicStageLabel, useTopicStore } from '@/stores/topic/useTopicStore'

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
  useDocumentTitle(query)
  // 分析阶段文案统一从 store 读，页面不再自己维护一份映射
  const stageLabel = useTopicStageLabel()

  const view = useRoomView()
  const { mode, depth, focus, archiveViewpoint, errorCopy, progressView, submitQuery, cancel } =
    useRoomAnalysis(query, viewpointId, view)
  const seats = useRoomSeats(focus, view?.viewpoints)
  const basePath = `/topic/${encodeURIComponent(query)}`
  const speakerIndex = Math.max(
    0,
    archiveViewpoint ? (view?.viewpoints ?? []).indexOf(archiveViewpoint) : 0,
  )
  const speakerSrc = KANSHAN_GIFS[speakerIndex % KANSHAN_GIFS.length]
  const panels = useRoomPanels()
  const { showArchive, toggleArchive } = panels
  const recommendations = useTopicStore((state) => state.recommendations)
  const tableIndex = Math.max(
    1,
    (recommendations?.items ?? []).findIndex((item) => item.title === query) + 1,
  )
  const archiveSources = useMemo(() => {
    if (!archiveViewpoint) return []
    const merged = archiveViewpoint.subViewpoints.flatMap((sub) => [
      ...sub.sources,
      ...sub.arguments.flatMap((argument) => argument.sources),
    ])
    return [...new Map(merged.map((source) => [source.id, source])).values()]
  }, [archiveViewpoint])
  const [pickedState, setPickedState] = useState<{ layer?: string; id: string } | null>(null)
  const picked = pickedState && pickedState.layer === viewpointId ? pickedState.id : null
  // 罗盘/子观点树里点一个观点：切选中，并且顺手把档案展开，保证点击一定有反馈
  const pick = useCallback(
    (id: string) => {
      setPickedState({ layer: viewpointId, id })
      if (!showArchive) toggleArchive()
    },
    [viewpointId, showArchive, toggleArchive],
  )
  const navRoot = {
    id: 'root',
    label: query,
    evidence: 'strong' as const,
    children: (view?.viewpoints ?? []).map((viewpoint) => ({
      id: viewpoint.id,
      label: viewpoint.label,
      evidence: evidenceOf(viewpoint.sourceCount),
      children: viewpoint.subViewpoints.map((sub) => ({
        id: sub.id,
        label: sub.label,
        evidence: evidenceOf(sub.sources.length),
        children: [] as never[],
      })),
    })),
  }

  const openArchive = useCallback(() => toggleArchive(), [toggleArchive])
  const parallax = usePointerParallax()

  return (
    <div className={styles.room}>
      <header className={styles.topbar}>
        <NavLink className={styles.back} to="/" viewTransition>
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
          <Button
            variant="ghost"
            size="sm"
            className={styles.toggle}
            data-on={panels.showArchive ? 'on' : 'off'}
            aria-expanded={panels.showArchive}
            aria-controls="room-archive"
            onClick={panels.toggleArchive}
          >
            观点档案
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={styles.toggle}
            data-on={panels.showNav ? 'on' : 'off'}
            aria-expanded={panels.showNav}
            aria-controls="room-nav"
            onClick={panels.toggleNav}
          >
            讨论导航
          </Button>
        </div>
      </header>

      <div className={styles.crumbs}>
        <NavLink
          className={styles.crumbUp}
          to={depth > 1 ? `/topic/${encodeURIComponent(query)}` : '/'}
        >
          ↑ {depth > 1 ? '上一层' : '大厅'}
        </NavLink>
        <NavLink className={styles.crumbLink} to="/">
          {query}
        </NavLink>
        {focus ? (
          <>
            <span className={styles.crumbSep} aria-hidden="true">
              /
            </span>
            <span className={styles.crumbCurrent}>{focus.label}</span>
          </>
        ) : null}
        <AppSteps className={styles.steps} current={depth > 1 ? 3 : 2} />
        <span className={styles.layer}>第 {depth} 层</span>
      </div>
      {mode === 'loading' ? (
        <AnalysisLoading
          query={query}
          stageLabel={stageLabel}
          progress={progressView}
          onCancel={cancel}
        />
      ) : null}

      {mode === 'error' ? (
        <section className={styles.errorBox} role="alert">
          <h1 className={styles.stageTitle}>{query}</h1>
          <p className={styles.errorTitle}>{errorCopy.title}</p>
          {errorCopy.hint ? <p className={styles.errorHint}>{errorCopy.hint}</p> : null}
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
          {panels.compact && (panels.showArchive || panels.showNav) ? (
            <button
              type="button"
              className={styles.scrim}
              aria-label="关闭侧栏"
              onClick={() => {
                if (panels.showArchive) panels.toggleArchive()
                if (panels.showNav) panels.toggleNav()
              }}
            />
          ) : null}

          {panels.showArchive && archiveViewpoint ? (
            <aside id="room-archive" className={styles.archive} aria-label="观点档案">
              <button
                className={styles.archiveClose}
                type="button"
                onClick={panels.toggleArchive}
                aria-label="收起观点档案"
              >
                ×
              </button>
              <div className={styles.archiveTabs} role="tablist" aria-label="左栏功能">
                <button
                  type="button"
                  role="tab"
                  aria-selected={panels.archiveTab === 'view'}
                  data-active={panels.archiveTab === 'view' ? 'true' : undefined}
                  onClick={() => panels.setArchiveTab('view')}
                >
                  查看观点
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={panels.archiveTab === 'chat'}
                  data-active={panels.archiveTab === 'chat' ? 'true' : undefined}
                  onClick={() => panels.setArchiveTab('chat')}
                >
                  看山对话
                </button>
              </div>

              {panels.archiveTab === 'chat' ? (
                <KanshanChat key={query} topic={query} viewpointLabel={archiveViewpoint.label} />
              ) : (
                <>
                  <p className={styles.archiveLayer}>
                    {focus ? `第 ${depth} 层 · ${focus.label} 的子观点` : `第 ${depth} 层 / 主观点`}
                  </p>
                  <h2 className={styles.archiveTitle}>{archiveViewpoint.headline}</h2>
                  <p className={styles.archiveBody}>{archiveViewpoint.summary}</p>

                  <div className={styles.speaker}>
                    {focus ? (
                      <SpeakerFace src={speakerSrc} label={archiveViewpoint.label} />
                    ) : (
                      <NavLink
                        className={styles.speakerLink}
                        to={`${basePath}/${archiveViewpoint.id}`}
                        aria-label={`查看观点：${archiveViewpoint.label}`}
                      >
                        <SpeakerFace src={speakerSrc} label={archiveViewpoint.label} />
                      </NavLink>
                    )}
                  </div>

                  <div className={styles.archiveSection}>
                    <h3 className={styles.archiveSectionTitle}>原文与上下文</h3>
                    <SourceList sources={archiveSources} emptyHint="这条归还没有可核查的来源。" />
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
                </>
              )}
            </aside>
          ) : null}

          <StageScene
            containerRef={parallax.ref}
            query={query}
            seats={seats}
            basePath={`/topic/${encodeURIComponent(query)}`}
            focusId={focus ? viewpointId : undefined}
            depth={depth}
            onOpenArchive={panels.showArchive ? undefined : openArchive}
            activeId={picked ?? focus?.id ?? null}
            tableIndex={tableIndex}
            summary={view.summary}
            mode={view.mode}
          />

          {panels.showNav ? (
            <DiscussionNav
              className={styles.navDrawer}
              root={navRoot}
              selectedId={picked ?? focus?.id ?? null}
              onSelect={pick}
              basePath={basePath}
              onClose={panels.toggleNav}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/** 讲述者：看山头 + 观点名。左栏普通展示与「跳进这一层」的链接共用一份 */
function SpeakerFace({ src, label }: { src: string; label: string }) {
  return (
    <>
      <img
        className={styles.speakerAvatar}
        src={src}
        alt=""
        width={200}
        height={200}
        loading="lazy"
        decoding="async"
      />
      <div className={styles.speakerText}>
        <b>{label}</b>
        <span>当前观点的讲述者</span>
      </div>
    </>
  )
}
