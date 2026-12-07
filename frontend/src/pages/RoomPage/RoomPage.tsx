import { useCallback, useState } from 'react'
import { NavLink, useLocation, useParams } from 'react-router'
import { getZhihuLoginUrl } from '@/api/auth'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { DiscussionNav } from '@/components/DiscussionNav/DiscussionNav'
import { RelatedPostsPanel } from '@/components/RelatedPosts/RelatedPosts'
import { KanshanChat } from '@/components/KanshanChat/KanshanChat'
import { evidenceOf } from '@/utils/evidence'
import { firstSentence, sourcesOfSubViewpoints } from '@/utils/roundtableViewModel'
import { SourceList } from '@/components/SourceList/SourceList'
import { StageScene } from '@/components/StageScene/StageScene'
import { BookOpen, Compass } from 'lucide-react'
import { Button } from '@/components/ui/Button/Button'
import { APP_NAME, KANSHAN_GIFS } from '@/constants/app'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useRelatedPosts } from '@/hooks/useRelatedPosts'
import { usePointerParallax } from '@/hooks/usePointerParallax'
import { useRoomQuery, useRoomSeats, useRoomView } from '@/hooks/useRoomView'
import { useRoomAnalysis } from '@/hooks/useRoomAnalysis'
import { useRoomPanels } from '@/hooks/useRoomPanels'
import { useTopicStageLabel } from '@/stores/topic/useTopicStore'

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
  const { viewpointId } = useParams()
  const location = useLocation()
  const query = useRoomQuery(location.pathname)
  useDocumentTitle(query)
  // 分析阶段文案统一从 store 读，页面不再自己维护一份映射
  const stageLabel = useTopicStageLabel()

  const view = useRoomView()
  const { mode, depth, focus, errorCopy, progressView, submitQuery, cancel } = useRoomAnalysis(
    query,
    viewpointId,
    view,
  )
  const seats = useRoomSeats(focus, view?.viewpoints)

  // Single independent request; presentation switches between the standalone panel and discussion nav.
  const relatedState = useRelatedPosts(query)
  const basePath = `/topic/${encodeURIComponent(query)}`
  const panels = useRoomPanels()
  const { openArchive, toggleNav, compact } = panels
  const [selection, setSelection] = useState<{ locationKey: string; id: string | null }>()
  const routeSeat = new URLSearchParams(location.search).get('seat')
  const selectedId = selection?.locationKey === location.key ? selection.id : routeSeat
  const activeSeat = seats.find((seat) => seat.id === selectedId)
  const archiveTab = activeSeat ? panels.archiveTab : 'view'
  const archiveSub = focus?.subViewpoints.find((sub) => sub.id === activeSeat?.id)
  const archiveViewpoint = focus
    ? undefined
    : view?.viewpoints.find((item) => item.id === activeSeat?.id)
  const archiveSources = archiveSub
    ? sourcesOfSubViewpoints([archiveSub])
    : (archiveViewpoint?.sources ?? [])
  // 看山对话要带上这一席的来源与理由：后端无状态，靠这份数据约束回答只能引这些来源
  const chatSeat = activeSeat
    ? {
        viewpointId: activeSeat.id,
        label: activeSeat.label,
        summary: archiveSub?.summary ?? archiveViewpoint?.summary ?? focus?.summary ?? '',
        subViewpoints: (archiveViewpoint?.subViewpoints ?? focus?.subViewpoints ?? []).map(
          (sub) => ({
            label: sub.label,
            summary: sub.summary,
            conditions: sub.conditions,
            risks: sub.risks,
          }),
        ),
        sources: archiveSources,
      }
    : null
  const speakerIndex = seats.findIndex((seat) => seat.id === activeSeat?.id)
  const speakerSrc = KANSHAN_GIFS[Math.max(speakerIndex, 0) % KANSHAN_GIFS.length]
  const pick = useCallback(
    (id: string | null) => {
      setSelection({ locationKey: location.key, id })
      openArchive()
    },
    [location.key, openArchive],
  )
  const onCompassNavigate = useCallback(
    (hasSeat: boolean) => {
      if (hasSeat) openArchive()
      else if (compact) toggleNav()
    },
    [compact, openArchive, toggleNav],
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
        evidence: evidenceOf(sourcesOfSubViewpoints([sub]).length),
        children: [] as never[],
      })),
    })),
  }

  const parallax = usePointerParallax()

  return (
    <div className={styles.room}>
      <header className={styles.topbar}>
        <div className={styles.topbarLead}>
          <NavLink className={styles.back} to="/" viewTransition>
            ← 大厅
          </NavLink>
          <nav className={styles.roomNav} aria-label="主导航">
            <NavLink className={styles.crumbLink} to="/ask">
              提问
            </NavLink>
          </nav>
        </div>
        <span className={styles.roomBrand}>
          {APP_NAME}
          <small>观点圆桌</small>
        </span>
        {/* 桌面停在顶栏，窄屏落到底部拇指区：同一组按钮，两种落点 */}
        <div className={styles.panelToggles}>
          {mode === 'overview' ? (
            <button
              type="button"
              className={styles.panelToggle}
              data-side="left"
              data-on={panels.showArchive ? 'on' : 'off'}
              aria-label="观点档案"
              aria-expanded={panels.showArchive}
              aria-controls="room-archive"
              onClick={panels.toggleArchive}
            >
              <BookOpen aria-hidden="true" size={18} />
              <span className={styles.panelToggleLabel} aria-hidden="true">
                档案
              </span>
            </button>
          ) : null}
          <button
            type="button"
            className={styles.panelToggle}
            data-side="right"
            data-on={panels.showNav ? 'on' : 'off'}
            aria-label={mode === 'overview' ? '讨论罗盘' : '相关帖子'}
            aria-expanded={panels.showNav}
            aria-controls="room-nav"
            onClick={panels.toggleNav}
          >
            <Compass aria-hidden="true" size={18} />
            <span className={styles.panelToggleLabel} aria-hidden="true">
              {mode === 'overview' ? '罗盘' : '帖子'}
            </span>
          </button>
        </div>
      </header>

      <div className={styles.crumbs}>
        <span className={styles.crumbLink}>{query}</span>
        {focus ? (
          <>
            <span className={styles.crumbSep} aria-hidden="true">
              /
            </span>
            <span className={styles.crumbCurrent}>{focus.label}</span>
          </>
        ) : null}
        <span className={styles.layer}>第 {depth} 层</span>
      </div>
      {mode !== 'overview' ? (
        <div className={styles.layout} data-archive="off" data-nav={panels.showNav ? 'on' : 'off'}>
          {panels.compact && panels.showNav ? (
            <button
              type="button"
              className={styles.scrim}
              aria-label="关闭侧栏"
              onClick={panels.toggleNav}
            />
          ) : null}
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
                {errorCopy.action === 'retry' ? (
                  <Button onClick={() => submitQuery(query)}>重新提交</Button>
                ) : null}
                {errorCopy.action === 'login' ? (
                  <Button asChild>
                    <a href={getZhihuLoginUrl()}>登录知乎</a>
                  </Button>
                ) : null}
                <Button
                  asChild
                  variant={
                    errorCopy.action === 'retry' || errorCopy.action === 'login'
                      ? 'outline'
                      : 'default'
                  }
                >
                  <NavLink to={'/ask?q=' + encodeURIComponent(query)}>修改问题</NavLink>
                </Button>
              </div>
            </section>
          ) : null}

          {panels.showNav ? (
            <RelatedPostsPanel
              related={relatedState}
              className={styles.navDrawer}
              onClose={panels.toggleNav}
            />
          ) : null}
        </div>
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

          {panels.showArchive ? (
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
                  aria-selected={archiveTab === 'view'}
                  data-active={archiveTab === 'view' ? 'true' : undefined}
                  onClick={() => panels.setArchiveTab('view')}
                >
                  查看观点
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={archiveTab === 'chat'}
                  disabled={!activeSeat}
                  data-active={archiveTab === 'chat' ? 'true' : undefined}
                  onClick={() => panels.setArchiveTab('chat')}
                >
                  看山对话
                </button>
              </div>

              {archiveTab === 'chat' && chatSeat ? (
                <KanshanChat key={query} topic={query} seat={chatSeat} />
              ) : activeSeat ? (
                <>
                  <p className={styles.archiveLayer}>
                    {focus ? focus.label + '的子观点' : '主观点'}
                  </p>
                  <h2 className={styles.archiveTitle} aria-live="polite">
                    {activeSeat.label}
                  </h2>
                  <p className={styles.archiveBody}>
                    {archiveSub?.summary ?? archiveViewpoint?.summary}
                  </p>
                  <div className={styles.speaker}>
                    <SpeakerFace src={speakerSrc} label={activeSeat.label} />
                  </div>
                  <div className={styles.archiveSection}>
                    <h3 className={styles.archiveSectionTitle}>来源与摘要</h3>
                    <SourceList sources={archiveSources} />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className={styles.archiveAction}
                    onClick={() => pick(null)}
                  >
                    返回本层总览
                  </Button>
                </>
              ) : (
                <>
                  <h2 className={styles.archiveTitle}>
                    {focus ? focus.label + ' · 子观点总览' : '本桌观点总览'}
                  </h2>
                  {focus?.summary ? <p className={styles.archiveBody}>{focus.summary}</p> : null}
                  {seats.length ? (
                    <ul className={styles.archiveSeats}>
                      {seats.map((seat) => (
                        <li key={seat.id}>
                          <Button type="button" variant="ghost" onClick={() => pick(seat.id)}>
                            <strong>{seat.label}</strong>
                            <span>{firstSentence(seat.bubble)}</span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className={styles.archiveBody}>这一层还没有可查看的观点。</p>
                  )}
                </>
              )}
            </aside>
          ) : null}

          <StageScene
            containerRef={parallax.ref}
            query={query}
            seats={seats}
            depth={depth}
            activeId={activeSeat?.id}
            onSelect={pick}
            summary={view.summary}
            mode={view.mode}
          />

          {panels.showNav ? (
            <DiscussionNav
              className={styles.navDrawer}
              root={navRoot}
              selectedId={activeSeat?.id ?? null}
              focusId={focus?.id}
              onSelect={pick}
              onNavigate={onCompassNavigate}
              basePath={basePath}
              related={relatedState}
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
        <span>当前席位</span>
      </div>
    </>
  )
}
