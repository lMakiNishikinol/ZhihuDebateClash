import { topicApi } from '@/api/topic'
import { toApiError } from '@/api/errors'
import type { DataOrigin, Discussion, Topic } from '@/api/topic/types'
import { createAppStore } from '@/stores/createAppStore'
import type { ApiErrorCode } from '@/types/api'
import type { RequestStatus } from '@/types/request'

/**
 * 议题域的全局状态。
 *
 * 约定：Store 与 UI 无关，只负责调用适配器、维护请求状态与归一化错误码；
 * 用户可见文案由页面通过 `@/utils/apiErrorMessages` 生成。
 */
interface TopicState {
  /** 预制议题列表。 */
  presets: Topic[]
  /** 列表的来源标注；接口未标注时为 `null`，页面显示「来源未标注」而不是猜成预制数据。 */
  presetsOrigin: DataOrigin | null
  presetsStatus: RequestStatus
  presetsError: ApiErrorCode | null

  /** 当前加载的议题 ID，用于避免重复请求同一议题。 */
  discussionTopicId: string | null
  discussion: Discussion | null
  discussionStatus: RequestStatus
  discussionError: ApiErrorCode | null

  /** 当前选中的观点与来源，页面用于高亮与来源抽屉。 */
  selectedPerspectiveId: string | null
  selectedSourceId: string | null

  loadPresets: () => Promise<void>
  loadDiscussion: (topicId: string) => Promise<void>
  selectPerspective: (perspectiveId: string) => void
  selectSource: (sourceId: string | null) => void
  resetDiscussion: () => void
}

export const useTopicStore = createAppStore<TopicState>()('topic', (set, get) => ({
  presets: [],
  presetsOrigin: null,
  presetsStatus: 'idle',
  presetsError: null,

  discussionTopicId: null,
  discussion: null,
  discussionStatus: 'idle',
  discussionError: null,

  selectedPerspectiveId: null,
  selectedSourceId: null,

  loadPresets: async () => {
    if (get().presetsStatus === 'loading') return

    set((draft) => {
      draft.presetsStatus = 'loading'
      draft.presetsError = null
    })

    try {
      const response = await topicApi.getPresets()
      set((draft) => {
        draft.presets = response.items
        // 契约里列表的 dataOrigin 是可选字段；缺失时保持 null，由页面显示「来源未标注」。
        draft.presetsOrigin = response.dataOrigin ?? null
        draft.presetsStatus = 'ready'
      })
    } catch (error) {
      set((draft) => {
        draft.presetsStatus = 'error'
        draft.presetsError = toApiError(error).code
      })
    }
  },

  loadDiscussion: async (topicId) => {
    const current = get()
    // 已加载或正在加载同一议题时直接复用，避免路由切换与 StrictMode 触发重复请求。
    if (
      current.discussionTopicId === topicId &&
      (current.discussionStatus === 'loading' || current.discussionStatus === 'ready')
    ) {
      return
    }

    set((draft) => {
      draft.discussionTopicId = topicId
      draft.discussion = null
      draft.discussionStatus = 'loading'
      draft.discussionError = null
      draft.selectedPerspectiveId = null
      draft.selectedSourceId = null
    })

    try {
      const discussion = await topicApi.createDiscussion({ presetId: topicId })
      set((draft) => {
        // 加载过程中用户可能已经切到别的议题，过期的响应不再写回。
        if (draft.discussionTopicId !== topicId) return
        draft.discussion = discussion
        draft.discussionStatus = 'ready'
        draft.selectedPerspectiveId = discussion.perspectives[0]?.id ?? null
      })
    } catch (error) {
      set((draft) => {
        if (draft.discussionTopicId !== topicId) return
        draft.discussionStatus = 'error'
        draft.discussionError = toApiError(error).code
      })
    }
  },

  selectPerspective: (perspectiveId) => {
    set((draft) => {
      draft.selectedPerspectiveId = perspectiveId
      draft.selectedSourceId = null
    })
  },

  selectSource: (sourceId) => {
    set((draft) => {
      draft.selectedSourceId = sourceId
    })
  },

  resetDiscussion: () => {
    set((draft) => {
      draft.discussionTopicId = null
      draft.discussion = null
      draft.discussionStatus = 'idle'
      draft.discussionError = null
      draft.selectedPerspectiveId = null
      draft.selectedSourceId = null
    })
  },
}))
