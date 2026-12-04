/**
 * 圆桌后端的线上数据结构（DTO）。
 *
 * 来源：`docs/前后端交接技术文档.md` 第 5、6、7 节与 `backend/src/schemas/roundtable.ts`。
 * 这里的字段名与后端一一对应，不做重命名；页面展示用的模型在 `@/api/topic/types`。
 */

/** 分析结果的可信来源类型。`mock` 是后端自带的演示数据，`fallback` 表示降级结果。 */
export type AnalysisMode = 'mock' | 'live' | 'fallback'

export interface SourceDTO {
  id: string
  title: string
  author?: string
  url: string
  excerpt: string
  contentType?: string
  publishedAt?: string
  voteUpCount?: number
  favoriteCount?: number
  /** 0–4，数值越大表示来源权威度越高。 */
  authorityLevel?: number
  rankingScore?: number
}

export interface ArgumentDTO {
  text: string
  sourceIds: string[]
}

export interface SubViewpointDTO {
  id: string
  label: string
  summary: string
  arguments: ArgumentDTO[]
  conditions: string[]
  risks: string[]
  sourceIds: string[]
  /** 0–1，表示「该分类是否被当前来源支持」的把握程度，不是事实正确率。 */
  confidence: number
}

export interface ViewpointDTO {
  id: string
  label: string
  summary: string
  subViewpoints: SubViewpointDTO[]
  sourceIds: string[]
  confidence: number
}

/** 同步分析结果；异步任务的 `result` 字段也是这个结构。 */
export interface RoundtableAnalysisDTO {
  sessionId: string
  mode: AnalysisMode
  topic: { query: string }
  summary: string
  viewpoints: ViewpointDTO[]
  sources: SourceDTO[]
  warnings: string[]
  retrieval: {
    requestedBudget: number
    collectedSources: number
    providerLimitApplied: boolean
  }
  generatedAt: string
}

/** `POST /api/roundtables/analyze` 与创建任务共用的请求体。 */
export interface AnalyzeRequestDTO {
  /** 1–300 字符的自由文本问题。 */
  query: string
  /** 1–200，默认 30。 */
  retrievalBudget?: number
}

export type AnalysisJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

/** 任务进度阶段，前端按阶段给出文案。 */
export type AnalysisJobStage = 'queued' | 'searching' | 'collecting_answers' | 'analyzing'

export interface AnalysisJobProgressDTO {
  stage: AnalysisJobStage
  collectedSources: number
  targetSources: number
}

export interface AnalysisJobErrorDTO {
  code: string
  message: string
}

/** 创建任务（202）与查询任务返回同一个结构。 */
export interface AnalysisJobDTO {
  jobId: string
  status: AnalysisJobStatus
  query: string
  retrievalBudget: number
  progress: AnalysisJobProgressDTO
  result?: RoundtableAnalysisDTO
  error?: AnalysisJobErrorDTO
  createdAt: string
  updatedAt: string
}

export type RecommendationMode = 'personalized' | 'hot' | 'cached_hot' | 'static'

export interface QuestionRecommendationDTO {
  title: string
  url?: string
  summary?: string
  thumbnailUrl?: string
  source: 'zhihu_hot' | 'static'
  reason: string
}

export interface RecommendationResultDTO {
  mode: RecommendationMode
  personalized: boolean
  /** 后端是否配置了 OAuth：为 false 时前端不显示登录入口。 */
  oauthAvailable: boolean
  fallbackReason?: string
  items: QuestionRecommendationDTO[]
  generatedAt: string
}

/** `GET /api/health` 的响应。 */
export interface HealthDTO {
  ok: boolean
  version: string
  mockMode: boolean
  stateStore: string
  jobRecovery: string
}

/**
 * 圆桌后端的适配器契约。
 *
 * 真实请求实现与离线演示实现都满足该接口，`./index.ts` 按配置装配。
 */
export interface RoundtableApi {
  getHealth: (options?: RequestOptions) => Promise<HealthDTO>
  getRecommendations: (limit: number, options?: RequestOptions) => Promise<RecommendationResultDTO>
  /** 同步分析，只用于调试；页面默认走异步任务。 */
  analyze: (request: AnalyzeRequestDTO, options?: RequestOptions) => Promise<RoundtableAnalysisDTO>
  createAnalysisJob: (
    request: AnalyzeRequestDTO,
    options?: RequestOptions,
  ) => Promise<AnalysisJobDTO>
  getAnalysisJob: (jobId: string, options?: RequestOptions) => Promise<AnalysisJobDTO>
}

export interface RequestOptions {
  signal?: AbortSignal
}
