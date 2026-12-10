import { useCallback, useEffect, useMemo } from 'react'

import { isApiError, type ApiError } from '@/api/errors'
import { getQuestionRecommendations } from '@/api/roundtable/roundtableApi'
import type {
  AnalysisJobStatus,
  AnalysisProgress,
  QuestionRecommendationResponse,
  RoundtableAnalysis,
} from '@/api/roundtable/types'
import { useAnalysisJob } from '@/hooks/useAnalysisJob'
import { clearAnalysisJob, readAnalysisJob, saveAnalysisJob } from '@/lib/analysisJobStorage'
import { useAuthStore } from '@/stores/auth/useAuthStore'
import { createAppStore } from '@/stores/createAppStore'

/**
 * 页面状态机。比后端 AnalysisJobStatus 多一个 idle，
 * 表示「还没有提交过任何问题」，用于区分首屏和失败重试。
 */
export type TopicStatus = 'idle' | AnalysisJobStatus

/** 分析阶段文案，对应交接文档 5.2 的建议表 */
export const STAGE_LABELS: Record<AnalysisProgress['stage'], string> = {
  queued: '正在准备圆桌',
  searching: '正在查找相关讨论',
  collecting_answers: '正在收集更多回答',
  analyzing: '正在整理不同观点',
}

interface TopicState {
  /** 最近一次提交或被编辑的问题 */
  query: string
  status: TopicStatus
  jobId?: string
  progress?: AnalysisProgress
  result?: RoundtableAnalysis
  error?: ApiError
  /** 推荐问题区独立于分析任务，互不影响 */
  recommendations?: QuestionRecommendationResponse
  recommendationUserId?: string
  recommendationsError?: ApiError
  isLoadingRecommendations: boolean
}

interface TopicActions {
  /** 只改输入框文本，不触发请求 */
  setQuery: (query: string) => void
  /** 清空错误提示，保留 query 与 result */
  clearAnalysisError: () => void
  /** 回到初始状态 */
  reset: () => void
  /** 拉取搜索页推荐问题（无需登录） */
  loadRecommendations: (limit?: number) => Promise<void>
}

export type TopicStore = TopicState & TopicActions

/** 显式列全每个字段，reset 时才能把不在初始值里的键也清掉 */
function createInitialState(): TopicState {
  return {
    query: '',
    status: 'idle',
    jobId: undefined,
    progress: undefined,
    result: undefined,
    error: undefined,
    recommendations: undefined,
    recommendationUserId: undefined,
    recommendationsError: undefined,
    isLoadingRecommendations: false,
  }
}

let pendingRecommendations: { userId: string | undefined } | undefined

export const useTopicStore = createAppStore<TopicStore>()('topic', (set) => ({
  ...createInitialState(),

  setQuery: (query) =>
    set((state) => {
      state.query = query
    }),

  clearAnalysisError: () =>
    set((state) => {
      state.error = undefined
    }),

  reset: () => {
    pendingRecommendations = undefined
    set((state) => {
      Object.assign(state, createInitialState())
      // 回到初始态等于放弃这一轮任务，跨页记录一并清掉
      clearAnalysisJob()
    })
  },

  loadRecommendations: async (limit = 4) => {
    const userId = useAuthStore.getState().user?.uid
    // 同一账号的在途请求去重，账号变化时允许新请求接替旧请求。
    if (pendingRecommendations && pendingRecommendations.userId === userId) return
    const request = { userId }
    pendingRecommendations = request

    set((state) => {
      state.isLoadingRecommendations = true
      state.recommendationsError = undefined
      if (state.recommendationUserId !== userId && state.recommendations?.personalized) {
        state.recommendations = undefined
      }
    })
    try {
      const data = await getQuestionRecommendations(limit)
      if (pendingRecommendations !== request) return
      set((state) => {
        state.recommendations = data
        state.recommendationUserId = userId
      })
      useAuthStore.getState().setOauthAvailable(data.oauthAvailable)
    } catch (error) {
      if (pendingRecommendations !== request) return
      set((state) => {
        state.recommendationsError = isApiError(error) ? error : undefined
      })
    } finally {
      if (pendingRecommendations === request) {
        pendingRecommendations = undefined
        set((state) => {
          state.isLoadingRecommendations = false
        })
      }
    }
  },
}))

/** 进入推荐页或会话用户变化时重新取推荐。匿名首屏可以与会话探测并行。 */
export function useQuestionRecommendations(limit: number) {
  const userId = useAuthStore((state) => state.user?.uid)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)
  const recommendations = useTopicStore((state) => {
    if (state.recommendations?.personalized && state.recommendationUserId !== userId) {
      return undefined
    }
    return state.recommendations
  })

  useEffect(() => {
    void loadRecommendations(limit)
  }, [limit, loadRecommendations, userId])

  return recommendations
}

/** 读取当前阶段文案，页面不必各自维护一份映射 */
export function useTopicStageLabel(): string | undefined {
  const stage = useTopicStore((state) => state.progress?.stage)
  return useMemo(() => (stage ? STAGE_LABELS[stage] : undefined), [stage])
}

/**
 * 把 useAnalysisJob 的生命周期接进 Store。
 *
 * 为什么分两层：Store 是跨组件单例，而轮询依赖组件级生命周期
 * （卸载必须清理定时器与在途请求）。所以 Store 只做纯状态容器，
 * 由页面调用本 Hook 一次，拿到 submit / resume / cancel 三个入口。
 *
 * 任务标识另外落在 sessionStorage（见 `@/lib/analysisJobStorage`）：
 * 组件卸载不会带走 jobId，重新挂载时先 `restoreAnalysis` 接回后端任务，
 * 只有确实没有可恢复记录时才创建新任务。
 */
export function useTopicAnalysis() {
  const job = useAnalysisJob({
    onCreated: (jobId, query) => {
      // 先记下这个标签页的任务：切页 / 刷新后按 jobId 恢复，而不是重新 POST
      saveAnalysisJob({ jobId, query })
      useTopicStore.setState((state) => {
        state.jobId = jobId
        state.status = 'queued'
      })
    },

    onProgress: (progress) =>
      useTopicStore.setState((state) => {
        state.progress = progress
        // queued 之外的所有阶段都归入 running；
        // 具体展示用 progress.stage + STAGE_LABELS，不需要更多状态位
        state.status = progress.stage === 'queued' ? 'queued' : 'running'
      }),

    onSucceeded: (result) =>
      useTopicStore.setState((state) => {
        state.status = 'succeeded'
        state.result = result
        state.error = undefined
      }),

    onFailed: (error) => {
      // 后端已经清理掉这个任务（过期 / 服务重启）：记录一并删掉，
      // 否则下次进房间会拿一个必然 404 的 jobId 去恢复
      if (error.code === 'ANALYSIS_JOB_NOT_FOUND') clearAnalysisJob()
      useTopicStore.setState((state) => {
        state.status = 'failed'
        state.error = error
      })
    },
  })

  const submitQuery = useCallback(
    (query: string, retrievalBudget?: number) => {
      const trimmed = query.trim()
      if (!trimmed) {
        return
      }

      // 同步清空上一轮结果，避免新任务进行中仍显示旧观点
      useTopicStore.setState((state) => {
        state.query = trimmed
        state.status = 'queued'
        state.jobId = undefined
        state.progress = undefined
        state.result = undefined
        state.error = undefined
      })

      job.submit(
        retrievalBudget === undefined ? { query: trimmed } : { query: trimmed, retrievalBudget },
      )
    },
    [job],
  )

  /**
   * 按 sessionStorage 里的记录恢复任务，返回是否恢复成功。
   *
   * 记录里的 query 必须与当前议题一致，才允许把 jobId 接回来：
   * 切到别的议题时，A 的任务标识不能被当成 B 的。
   */
  const restoreAnalysis = useCallback(
    (query: string): boolean => {
      const record = readAnalysisJob()
      if (!record || record.query !== query) {
        return false
      }

      useTopicStore.setState((state) => {
        state.query = query
        state.status = 'queued'
        state.jobId = record.jobId
        state.progress = undefined
        state.result = undefined
        state.error = undefined
      })
      job.resume(record.jobId)
      return true
    },
    [job],
  )

  const cancelAnalysis = useCallback(() => {
    job.cancel()
    // 用户明确放弃：跨页记录一起清掉，回来时不会再恢复这个任务
    clearAnalysisJob()
    // 取消是用户主动行为，不应留下错误提示；query 保留，方便改词重试
    useTopicStore.setState((state) => {
      state.status = 'idle'
      state.jobId = undefined
      state.progress = undefined
      state.result = undefined
      state.error = undefined
    })
  }, [job])

  return useMemo(
    () => ({ submitQuery, restoreAnalysis, cancelAnalysis }),
    [submitQuery, restoreAnalysis, cancelAnalysis],
  )
}
