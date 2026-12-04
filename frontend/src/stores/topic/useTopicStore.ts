import { topicApi } from '@/api/topic'
import { toApiError } from '@/api/errors'
import type { DataOrigin, Discussion, Topic } from '@/api/topic/types'
import { createAppStore } from '@/stores/createAppStore'
import { useAuthStore } from '@/stores/auth/useAuthStore'
import type { ApiErrorCode } from '@/types/api'
import type { RequestStatus } from '@/types/request'

/**
 * 议题域的全局状态。
 *
 * 约定：Store 与 UI 无关，只负责调用视图适配器、维护请求状态与归一化错误码；
 * 用户可见文案由页面通过 `@/utils/apiErrorMessages` 生成。
 *
 * 每次请求都带一个 `AbortController`：重新加载同一议题或切换议题时取消上一次
 * 请求，避免旧任务（分析可能持续数十秒）的结果覆盖当前页面。
 */

let presetsController: AbortController | null = null
let discussionController: AbortController | null = null

interface TopicState {
  /** 推荐问题（视图层的议题列表）。 */
  presets: Topic[]
  /** 列表来源标注；后端模式未映射成功时为 `null`。 */
  presetsOrigin: DataOrigin | null
  presetsStatus: RequestStatus
  presetsError: ApiErrorCode | null

  /** 当前加载的议题 ID，用于避免重复请求同一议题。 */
  discussionTopicId: string | null
  discussion: Discussion | null
  discussionStatus: RequestStatus
  discussionError: ApiErrorCode | null

  /** 当前选中的观点与来源，页面用于高亮与来源展示。 */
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

    presetsController?.abort()
    const controller = new AbortController()
    presetsController = controller

    set((draft) => {
      draft.presetsStatus = 'loading'
      draft.presetsError = null
    })

    try {
      const result = await topicApi.getRecommendedTopics({ signal: controller.signal })
      if (controller.signal.aborted) return

      set((draft) => {
        draft.presets = result.topics
        draft.presetsOrigin = result.origin
        draft.presetsStatus = 'ready'
      })

      // 后端是否支持 OAuth 只从推荐接口得知，这里同步给登录入口。
      useAuthStore.getState().setOauthAvailable(result.oauthAvailable)
    } catch (error) {
      if (controller.signal.aborted) return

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

    discussionController?.abort()
    const controller = new AbortController()
    discussionController = controller

    set((draft) => {
      draft.discussionTopicId = topicId
      draft.discussion = null
      draft.discussionStatus = 'loading'
      draft.discussionError = null
      draft.selectedPerspectiveId = null
      draft.selectedSourceId = null
    })

    try {
      const discussion = await topicApi.analyzeTopic(topicId, { signal: controller.signal })
      if (controller.signal.aborted) return

      set((draft) => {
        // 加载过程中用户可能已经切到别的议题，过期的响应不再写回。
        if (draft.discussionTopicId !== topicId) return
        draft.discussion = discussion
        draft.discussionStatus = 'ready'
        draft.selectedPerspectiveId = discussion.perspectives[0]?.id ?? null
      })
    } catch (error) {
      if (controller.signal.aborted) return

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
    discussionController?.abort()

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
