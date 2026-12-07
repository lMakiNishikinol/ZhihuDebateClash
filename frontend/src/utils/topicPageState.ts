/**
 * 把 Store 的原始状态收敛成页面可直接消费的视图状态。
 *
 * 原型 prototypes/roundtable-flow 有 6 个界面态：entry / loading / overview / focus / ask / error。
 * 本文件只负责判断「当前应该处于哪个态」，以及每个态需要的文案和可操作性，
 * 不涉及任何组件实现。
 */
import type { ApiError } from '@/api/errors'
import type { TopicStatus } from '@/stores/topic/useTopicStore'

/** 由数据派生的界面态；focus / ask 由页面自身的选择交互决定，不在此处派生 */
export type PageMode = 'entry' | 'loading' | 'overview' | 'error'

/** 错误面板建议的主操作 */
export type ErrorAction = 'retry' | 'login' | 'wait' | 'edit' | 'none'

export interface PageStateInput {
  status: TopicStatus
  hasResult: boolean
  error?: ApiError
  isLoadingRecommendations: boolean
}

export interface PageState {
  mode: PageMode
  /** 是否应禁用提交按钮。queued / running 阶段重复提交会产生新任务 */
  isBusy: boolean
  /** 是否应显示错误面板 */
  showError: boolean
  /** 错误是否值得给「重试」按钮，来自 ApiError.retryable */
  canRetry: boolean
  /** 是否属于登录态问题，页面应引导重新登录而非重试 */
  requiresLogin: boolean
  /** 首屏推荐区是否在加载，与主分析流程互不影响 */
  isRecommendationsLoading: boolean
}

export function toPageState(input: PageStateInput): PageState {
  const { status, hasResult, error, isLoadingRecommendations } = input

  let mode: PageMode
  if (status === 'succeeded' && hasResult) {
    mode = 'overview'
  } else if (status === 'failed') {
    mode = 'error'
  } else if (status === 'queued' || status === 'running') {
    mode = 'loading'
  } else {
    // idle：尚未提交
    mode = 'entry'
  }

  return {
    mode,
    isBusy: status === 'queued' || status === 'running',
    showError: mode === 'error',
    canRetry: Boolean(error?.retryable),
    requiresLogin: Boolean(error?.requiresLogin),
    isRecommendationsLoading: isLoadingRecommendations,
  }
}

interface ErrorCopy {
  title: string
  hint?: string
  action: ErrorAction
}

/**
 * 高频错误码的具体文案。后端 message 本身已可展示，
 * 这里补充的是「用户接下来该做什么」。
 */
const ERROR_COPY: Record<string, ErrorCopy> = {
  NO_ZHIHU_RESULTS: {
    title: '没有找到相关讨论',
    hint: '换个更具体的问法，或换成推荐问题试试。',
    action: 'edit',
  },
  ANALYSIS_JOB_TIMEOUT: {
    title: '分析超时',
    hint: '这个问题涉及的讨论较多，可以稍后重新提交。',
    action: 'retry',
  },
  ANALYSIS_JOB_INTERRUPTED: {
    title: '任务被中断',
    hint: '服务曾重启，请重新提交这个问题。',
    action: 'retry',
  },
  ANALYSIS_JOB_NOT_FOUND: {
    // 恢复 sessionStorage 里的旧任务时命中：后端只保留终态约 15 分钟
    title: '任务已过期',
    hint: '分析结果只保留约 15 分钟，请重新提交这个问题。',
    action: 'retry',
  },
  ZHIHU_RATE_LIMITED: {
    title: '请求过于频繁',
    hint: '等一会儿再试。',
    action: 'wait',
  },
  ANALYSIS_JOB_QUEUE_FULL: {
    title: '当前任务较多',
    hint: '稍后再提交新的问题。',
    action: 'wait',
  },
  NETWORK_ERROR: {
    title: '无法连接服务器',
    hint: '检查网络，或确认后端服务是否已启动。',
    action: 'retry',
  },
  ZHIHU_NOT_CONFIGURED: {
    title: '后端尚未配置',
    hint: '缺少知乎 Access Secret，请联系负责部署的同学。',
    action: 'none',
  },
}

export function toErrorCopy(error: ApiError | undefined): ErrorCopy {
  if (!error) {
    return { title: '分析失败', action: 'none' }
  }

  const known: ErrorCopy | undefined = ERROR_COPY[error.code]
  if (known) {
    return known
  }

  if (error.requiresLogin) {
    return {
      title: '需要重新登录',
      hint: '登录状态已失效，登录后可以继续使用个性化推荐。',
      action: 'login',
    }
  }

  return {
    title: '分析失败',
    // 后端 message 已在 error.message，这里补充操作建议
    hint: error.retryable ? error.message : undefined,
    action: error.retryable ? 'retry' : 'none',
  }
}
