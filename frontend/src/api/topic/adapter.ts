import { ApiError } from '@/api/errors'
import type {
  RecommendationResultDTO,
  RoundtableApi,
  SourceDTO,
  ViewpointDTO,
} from '@/api/roundtable/types'
import {
  ANALYSIS_DEFAULT_BUDGET,
  ANALYSIS_JOB_POLL_INTERVAL_MS,
  isApiErrorCode,
} from '@/constants/api'
import type { ApiErrorCode } from '@/types/api'
import type {
  DataOrigin,
  Discussion,
  Perspective,
  RecommendedTopics,
  Source,
  TopicApi,
} from './types'

/**
 * 后端 DTO → 页面视图模型的映射层。
 *
 * 这一层是本轮「只换数据层」的关键：页面继续吃 `Topic / Perspective / Discussion`，
 * 后端换成推荐问题 + 异步分析任务后，差异全部在这里吸收：
 * - 议题 `id` 承载 URL 编码后的提问文本（后端分析接口只接受自由文本 `query`）；
 * - 后端的 `mode` 映射为数据来源标注；
 * - 后端的 `confidence` 不是事实正确率，低置信度转成「不确定说明」；
 * - 后端没有观点关系，`edges` 恒为空数组，绝不凭空造边。
 */

/** 推荐模式 → 数据来源标注。 */
const RECOMMENDATION_MODE_ORIGIN: Record<RecommendationResultDTO['mode'], DataOrigin> = {
  personalized: 'live',
  hot: 'live',
  cached_hot: 'cache',
  static: 'preset',
}

const ANALYSIS_MODE_ORIGIN: Record<'mock' | 'live' | 'fallback', DataOrigin> = {
  mock: 'preset',
  live: 'live',
  fallback: 'cache',
}

/** 低于该置信度时在观点下加一句不确定说明。 */
const CONFIDENCE_NOTE_THRESHOLD = 0.7

/** 轮询上限，避免后端异常时前端无限请求。后端任务上限是 10 分钟。 */
const MAX_POLL_ATTEMPTS = 400

function encodeQuery(query: string): string {
  return encodeURIComponent(query)
}

function mapSources(sources: SourceDTO[]): Source[] {
  return sources.map((source) => ({
    id: source.id,
    url: source.url,
    summary: source.excerpt,
  }))
}

function uncertaintyFor(viewpoint: ViewpointDTO): string | null {
  if (viewpoint.confidence >= CONFIDENCE_NOTE_THRESHOLD) return null

  const percent = Math.round(viewpoint.confidence * 100)
  return `AI 对这一分类被来源支持程度的把握约为 ${percent}%，它不是事实正确率。`
}

function mapPerspectives(viewpoints: ViewpointDTO[]): Perspective[] {
  return viewpoints.map((viewpoint) => ({
    id: viewpoint.id,
    label: viewpoint.label,
    text: viewpoint.summary,
    sourceIds: viewpoint.sourceIds,
    // 后端只做 AI 归纳，没有人工归纳或原文摘要，如实标注。
    origin: 'ai',
    uncertainty: uncertaintyFor(viewpoint),
  }))
}

function buildNotice(warnings: string[], collectedSources: number): string | null {
  const parts = [...warnings]
  if (collectedSources === 0) {
    parts.push('本次没有采集到可用来源，观点仅供参考。')
  }
  return parts.length > 0 ? parts.join('；') : null
}

/** 推荐问题 → 议题列表。 */
export function mapRecommendations(result: RecommendationResultDTO): RecommendedTopics {
  return {
    topics: result.items.map((item) => ({
      id: encodeQuery(item.title),
      title: item.title,
      url: item.url ?? null,
      type: 'question' as const,
    })),
    origin: RECOMMENDATION_MODE_ORIGIN[result.mode] ?? null,
    oauthAvailable: result.oauthAvailable,
  }
}

/** 分析结果 → 讨论视图。 */
export function mapAnalysis(analysis: {
  mode: 'mock' | 'live' | 'fallback'
  topic: { query: string }
  summary: string
  viewpoints: ViewpointDTO[]
  sources: SourceDTO[]
  warnings: string[]
  retrieval: { collectedSources: number }
}): Discussion {
  const query = analysis.topic.query

  return {
    topic: {
      id: encodeQuery(query),
      title: query,
      url: null,
      type: 'question',
    },
    dataOrigin: ANALYSIS_MODE_ORIGIN[analysis.mode] ?? 'live',
    sources: mapSources(analysis.sources),
    perspectives: mapPerspectives(analysis.viewpoints),
    edges: [],
    notice: buildNotice(analysis.warnings, analysis.retrieval.collectedSources),
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', handleAbort)
      resolve()
    }, ms)

    function handleAbort() {
      clearTimeout(timer)
      reject(new ApiError('REQUEST_CANCELLED', '请求已取消。'))
    }

    if (signal?.aborted) {
      handleAbort()
      return
    }
    signal?.addEventListener('abort', handleAbort, { once: true })
  })
}

/** 任务失败时的错误码可能来自后端字符串，未知码回退到 INTERNAL_ERROR。 */
function jobFailureCode(code: string | undefined): ApiErrorCode {
  if (isApiErrorCode(code)) return code
  return 'INTERNAL_ERROR'
}

/**
 * 创建异步分析任务并轮询到终态。
 *
 * 为什么不直接用同步接口：交接文档明确同步接口只适合调试，
 * 真实检索可能远超前端超时；异步任务还能展示阶段与来源进度。
 */
async function analyzeWithJob(
  api: RoundtableApi,
  query: string,
  pollIntervalMs: number,
  maxPollAttempts: number,
  signal?: AbortSignal,
): Promise<Discussion> {
  let job = await api.createAnalysisJob(
    { query, retrievalBudget: ANALYSIS_DEFAULT_BUDGET },
    { signal },
  )

  for (let attempt = 0; attempt < maxPollAttempts; attempt += 1) {
    if (job.status === 'succeeded' && job.result) {
      return mapAnalysis(job.result)
    }

    if (job.status === 'failed') {
      throw new ApiError(jobFailureCode(job.error?.code), job.error?.message ?? '分析任务失败。')
    }

    await sleep(pollIntervalMs, signal)
    job = await api.getAnalysisJob(job.jobId, { signal })
  }

  throw new ApiError('ANALYSIS_JOB_TIMEOUT', '分析任务等待超时，请稍后重试。')
}

interface TopicApiConfig {
  /** 轮询间隔；测试里传 0 可以立即推进。 */
  pollIntervalMs?: number
  /** 轮询次数上限；测试里可以调小，生产默认 400 次（约 12 分钟）。 */
  maxPollAttempts?: number
}

/**
 * 用圆桌后端适配器组装出议题域适配器。
 *
 * 真实后端与离线演示后端共用这一层，因此两种模式下的映射逻辑完全一致。
 */
export function createTopicApi(api: RoundtableApi, config: TopicApiConfig = {}): TopicApi {
  const pollIntervalMs = config.pollIntervalMs ?? ANALYSIS_JOB_POLL_INTERVAL_MS
  const maxPollAttempts = config.maxPollAttempts ?? MAX_POLL_ATTEMPTS

  return {
    async getRecommendedTopics(options = {}): Promise<RecommendedTopics> {
      const result = await api.getRecommendations(options.limit ?? 6, { signal: options.signal })
      return mapRecommendations(result)
    },

    async analyzeTopic(topicId, options = {}): Promise<Discussion> {
      // 路由参数已经被 React Router 解码一次，这里就是原始提问文本。
      const query = topicId.trim()
      if (!query) {
        throw new ApiError('INVALID_REQUEST', '缺少提问内容，请返回议题入口重新选择。')
      }
      return analyzeWithJob(api, query, pollIntervalMs, maxPollAttempts, options.signal)
    },
  }
}

/** 供测试与页面复用的常量。 */
export { CONFIDENCE_NOTE_THRESHOLD, MAX_POLL_ATTEMPTS }
