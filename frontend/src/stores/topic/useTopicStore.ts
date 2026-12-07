import { useCallback, useMemo } from 'react'

import { isApiError, type ApiError } from '@/api/errors'
import { getQuestionRecommendations } from '@/api/roundtable/roundtableApi'
import type {
  AnalysisJobStatus,
  AnalysisProgress,
  QuestionRecommendationResponse,
  RoundtableAnalysis,
} from '@/api/roundtable/types'
import { useAnalysisJob } from '@/hooks/useAnalysisJob'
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
    recommendationsError: undefined,
    isLoadingRecommendations: false,
  }
}

export const useTopicStore = createAppStore<TopicStore>()('topic', (set, get) => ({
  ...createInitialState(),

  setQuery: (query) =>
    set((state) => {
      state.query = query
    }),

  clearAnalysisError: () =>
    set((state) => {
      state.error = undefined
    }),

  reset: () =>
    set((state) => {
      Object.assign(state, createInitialState())
    }),

  loadRecommendations: async (limit = 4) => {
    // 进行中的请求只留一个：StrictMode 会把挂载 effect 连跑两遍，第二次在这里直接返回，
    // 复用第一次的结果；请求结束后开关归零，重新进入页面（新挂载）就会再抽一次。
    if (get().isLoadingRecommendations) return
    set((state) => {
      state.isLoadingRecommendations = true
      state.recommendationsError = undefined
    })
    try {
      const data = await getQuestionRecommendations(limit)
      set((state) => {
        state.recommendations = data
        state.isLoadingRecommendations = false
      })
    } catch (error) {
      set((state) => {
        state.recommendationsError = isApiError(error) ? error : undefined
        state.isLoadingRecommendations = false
      })
    }
  },
}))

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
 * 由页面调用本 Hook 一次，拿到 submit / cancel 两个入口。
 */
export function useTopicAnalysis() {
  const job = useAnalysisJob({
    onCreated: (jobId) =>
      useTopicStore.setState((state) => {
        state.jobId = jobId
        state.status = 'queued'
      }),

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

    onFailed: (error) =>
      useTopicStore.setState((state) => {
        state.status = 'failed'
        state.error = error
      }),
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

  const cancelAnalysis = useCallback(() => {
    job.cancel()
    // 取消是用户主动行为，不应留下错误提示；query 保留，方便改词重试
    useTopicStore.setState((state) => {
      state.status = 'idle'
      state.jobId = undefined
      state.progress = undefined
      state.result = undefined
      state.error = undefined
    })
  }, [job])

  return useMemo(() => ({ submitQuery, cancelAnalysis }), [submitQuery, cancelAnalysis])
}
