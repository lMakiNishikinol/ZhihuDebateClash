import { useMemo } from 'react'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { sourcesOfSubViewpoints, toRoundtableView } from '@/utils/roundtableViewModel'
import type { ViewpointView } from '@/utils/roundtableViewModel'

/** 把路由里的 topicId 解成可读的提问文本；非法百分号编码按原文处理。 */
export function useRoomQuery(pathname: string): string {
  return useMemo(() => {
    const topicId = pathname.split('/')[2]
    if (!topicId) return ''
    try {
      return decodeURIComponent(topicId).trim()
    } catch {
      return topicId.trim()
    }
  }, [pathname])
}

/** 分析结果转成视图模型。store 不变就不重算，避免下游 memo 全部失效。 */
export type RoomViewInput = ReturnType<typeof toRoundtableView> | undefined

export function useRoomView() {
  const result = useTopicStore((state) => state.result)
  return useMemo(() => (result ? toRoundtableView(result) : undefined), [result])
}

/** 座位数据：第 1 层是主观点，第 2 层是某个观点下的子观点。 */
export function useRoomSeats(
  focus: Pick<ViewpointView, 'subViewpoints'> | undefined,
  viewpoints: ViewpointView[] | undefined,
) {
  return useMemo(() => {
    if (focus) {
      return focus.subViewpoints.map((sub) => ({
        id: sub.id,
        label: sub.label,
        bubble: sub.summary,
        sourceCount: sourcesOfSubViewpoints([sub]).length,
        childCount: 0,
      }))
    }
    return (viewpoints ?? []).map((viewpoint) => ({
      id: viewpoint.id,
      label: viewpoint.label,
      bubble: viewpoint.headline,
      sourceCount: viewpoint.sourceCount,
      childCount: viewpoint.subViewpoints.length,
    }))
  }, [focus, viewpoints])
}

/** 观点 id 对应的层号：有 id 且能命中就是第 2 层，否则第 1 层。 */
export function useRoomDepth(viewpointId: string | undefined, found: boolean): number {
  return viewpointId ? (found ? 2 : 1) : 1
}
