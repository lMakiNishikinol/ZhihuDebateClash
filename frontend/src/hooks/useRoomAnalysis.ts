import { useEffect, useMemo, useRef } from 'react'
import type { ViewpointView } from '@/utils/roundtableViewModel'
import { useTopicAnalysis, useTopicStore } from '@/stores/topic/useTopicStore'
import { toErrorCopy, toPageState } from '@/utils/topicPageState'
import { toProgressView } from '@/utils/roundtableViewModel'
import { useRoomDepth, type RoomViewInput } from './useRoomView'

/**
 * 房间的取数与状态机。
 *
 * 只负责「这个议题要不要重新分析、现在是哪一层、失败文案是什么」，
 * 不碰任何布局与样式，房间页因此可以只做渲染。
 */
export function useRoomAnalysis(
  query: string,
  viewpointId: string | undefined,
  view: RoomViewInput,
) {
  const status = useTopicStore((state) => state.status)
  const progress = useTopicStore((state) => state.progress)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  // 每个议题只自动提交一次；卸载只取消在途任务，保留已有结果。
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
    hasResult: Boolean(result) && result?.topic.query === query,
    error,
    isLoadingRecommendations: false,
  })
  // 刚进页面还没提交时按加载态渲染，避免出现没有 h1 的空页
  const mode = page.mode === 'entry' ? 'loading' : page.mode

  const viewpoints = useMemo(() => view?.viewpoints ?? [], [view])
  const focus: ViewpointView | undefined = useMemo(
    () => (viewpointId ? viewpoints.find((item) => item.id === viewpointId) : undefined),
    [viewpointId, viewpoints],
  )
  const depth = useRoomDepth(viewpointId, Boolean(focus))

  return {
    status,
    mode,
    depth,
    focus,
    archiveViewpoint: focus ?? viewpoints[0],
    errorCopy: toErrorCopy(error),
    progressView: toProgressView(progress),
    submitQuery,
    cancel: cancelAnalysis,
  }
}
