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
  const { submitQuery, restoreAnalysis, cancelAnalysis } = useTopicAnalysis()

  // 每次挂载对每个议题只判断一次：有结果直接用，有任务记录就恢复，都没有才创建。
  // 卸载只停止本组件的轮询（由 useAnalysisJob 负责），不动后端任务，
  // 所以切页 / 刷新回来能接着看，而不是回到初始态或重新分析。
  const requestedQuery = useRef<string | null>(null)
  useEffect(() => {
    if (!query || requestedQuery.current === query) return

    requestedQuery.current = query
    const state = useTopicStore.getState()
    const alreadyShown = state.status === 'succeeded' && state.result?.topic.query === query
    if (!alreadyShown) {
      // 同一议题还有后端任务（可能在跑，也可能在别处已结束）就按 jobId 接回去
      if (!restoreAnalysis(query)) submitQuery(query)
    }

    return () => {
      // 只放弃本组件这次的「已处理」标记：StrictMode 的重复挂载会重新走一遍判断，
      // 后端任务与 sessionStorage 记录都保持不动
      requestedQuery.current = null
    }
  }, [query, submitQuery, restoreAnalysis])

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
    errorCopy: toErrorCopy(error),
    progressView: toProgressView(progress),
    submitQuery,
    cancel: cancelAnalysis,
  }
}
