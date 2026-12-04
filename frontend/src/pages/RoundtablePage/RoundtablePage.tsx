import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { TopicWorkspace } from '@/components/TopicWorkspace/TopicWorkspace'
import { useTopicAnalysis, useTopicStageLabel, useTopicStore } from '@/stores/topic/useTopicStore'
import { toPageState } from '@/utils/topicPageState'
import { toProgressView, toRoundtableView } from '@/utils/roundtableViewModel'
import styles from './RoundtablePage.module.css'

/**
 * 圆桌讨论页：`/topic/:topicId`。
 *
 * `:topicId` 是 URL 编码后的提问文本（后端分析接口只接受自由文本 `query`），
 * 因此这个地址可以直接分享。打开时若 Store 里没有对应结果，就用同一个问题
 * 重新发起一次异步分析，而不是伪造结果。
 */
export function RoundtablePage() {
  const { topicId } = useParams()

  const query = useMemo(() => {
    if (!topicId) return ''
    try {
      return decodeURIComponent(topicId).trim()
    } catch {
      // 非法百分号编码时按原文处理，不让整页崩掉
      return topicId.trim()
    }
  }, [topicId])

  const status = useTopicStore((state) => state.status)
  const progress = useTopicStore((state) => state.progress)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)

  const stageLabel = useTopicStageLabel()
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  const [selectedViewpointId, setSelectedViewpointId] = useState<string | null>(null)

  // 每个议题自动提交一次；失败后由用户点「重新提交」，不自动循环。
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
      // 卸载（含 StrictMode 的先卸后挂）时停掉**在途**任务并放掉去重标记，
      // 否则重新挂载会因为 status 仍是 queued 而永远不重新提交。
      // 已经有结果时不清理，避免从圆桌页跳到观点关系页时白跑一次分析。
      requestedQuery.current = null
      const latest = useTopicStore.getState()
      if (latest.status === 'queued' || latest.status === 'running') {
        cancelAnalysis()
      }
    }
  }, [query, submitQuery, cancelAnalysis])

  const page = toPageState({
    status,
    hasResult: Boolean(result),
    error,
    isLoadingRecommendations: false,
  })
  const view = result ? toRoundtableView(result) : undefined
  const progressView = toProgressView(progress)

  const viewpoints = view?.viewpoints ?? []
  const activeViewpointId = viewpoints.some((item) => item.id === selectedViewpointId)
    ? selectedViewpointId
    : null

  const retry = () => {
    if (!query) return
    submitQuery(query)
    setSelectedViewpointId(null)
  }

  if (!query) {
    return (
      <section className={styles.empty}>
        <h1 className={styles.emptyTitle}>这个地址里没有议题</h1>
        <p className={styles.emptyText}>
          圆桌讨论页的议题写在地址里。回到议题入口，输入一个问题或从推荐里挑一个再进来。
        </p>
        <Button asChild>
          <NavLink to="/">回到议题入口</NavLink>
        </Button>
      </section>
    )
  }

  return (
    <section className={styles.page}>
      <nav className={styles.crumbs} aria-label="面包屑">
        <NavLink className={styles.crumbLink} to="/">
          议题入口
        </NavLink>
        <span className={styles.crumbSep} aria-hidden="true">
          /
        </span>
        <span className={styles.crumbCurrent} aria-current="page">
          圆桌讨论
        </span>
        <NavLink className={styles.mapLink} to={`/topic/${encodeURIComponent(query)}/map`}>
          查看观点关系
        </NavLink>
      </nav>

      <TopicWorkspace
        mode={page.mode}
        query={query}
        error={error}
        stageLabel={stageLabel}
        progress={progressView}
        result={view}
        selectedViewpointId={activeViewpointId}
        onSelectViewpoint={setSelectedViewpointId}
        isBusy={page.isBusy}
        onRetry={retry}
        onChangeQuery={cancelAnalysis}
        onCancel={cancelAnalysis}
      />
    </section>
  )
}
