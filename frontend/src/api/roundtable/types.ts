/**
 * 与后端 backend/src/schemas/roundtable.ts、backend/src/services/analysisJobService.ts
 * 保持一对一对应。后端字段变化时先改这里，再改调用方。
 */

/** 创建分析任务的请求体，与 AnalyzeRequestSchema 的输入一致 */
export interface AnalyzeRequestInput {
  /** 1～300 字符，后端会 trim */
  query: string
  /** 1～200，默认 30；Demo 建议 30～100 */
  retrievalBudget?: number
}

/** 分析结果来源：真实检索 / Mock / 降级 */
export type AnalysisMode = 'mock' | 'live' | 'fallback'

/**
 * 来源条目。id 形如 s1、s2，观点与论据的 sourceIds 都指向这里。
 * URL 由后端校验过格式，publishedAt 为 ISO 8601 字符串。
 */
export interface Source {
  id: string
  title: string
  author?: string
  url: string
  excerpt: string
  contentType?: string
  publishedAt?: string
  commentCount?: number
  voteUpCount?: number
  favoriteCount?: number
  /** 知乎侧权威等级，0～4 */
  authorityLevel?: number
  /** 后端按赞同、收藏、权威等级算出的排序分 */
  rankingScore?: number
}

/** 单条论据，text 为归纳后的表述，不是答主原话 */
export interface Argument {
  text: string
  sourceIds: string[]
}

/** 子观点：一个宏观看法下的具体理由、适用条件与风险 */
export interface SubViewpoint {
  id: string
  label: string
  summary: string
  arguments: Argument[]
  conditions: string[]
  risks: string[]
  sourceIds: string[]
  /**
   * 0～1，表示 AI 对「该分类是否被当前来源支持」的把握程度。
   * 不要展示成事实正确率，也不要在 UI 里叫「可信度」。
   */
  confidence: number
}

/** 大观点：对议题的一种立场归纳 */
export interface Viewpoint {
  id: string
  label: string
  summary: string
  subViewpoints: SubViewpoint[]
  sourceIds: string[]
  /** 同 SubViewpoint.confidence 的语义与展示约束 */
  confidence: number
}

/** 检索预算与实际收集情况的对照，用于结果页说明「为什么只有 N 条」 */
export interface RetrievalSummary {
  requestedBudget: number
  collectedSources: number
  /** 是否因为单次搜索上限而被截断（同步接口预算 >10 时为 true） */
  providerLimitApplied: boolean
}

/** 完整分析结果，即任务 succeeded 后的 result 字段 */
export interface RoundtableAnalysis {
  sessionId: string
  mode: AnalysisMode
  topic: { query: string }
  summary: string
  viewpoints: Viewpoint[]
  sources: Source[]
  /** 需要展示给用户的提示，例如「观点由 AI 归纳，请核对原文」 */
  warnings: string[]
  retrieval: RetrievalSummary
  /** ISO 8601 字符串 */
  generatedAt: string
}

/** 任务进度阶段，对应文档 5.2 的阶段文案表 */
export type AnalysisJobStage = 'queued' | 'searching' | 'collecting_answers' | 'analyzing'

export interface AnalysisProgress {
  stage: AnalysisJobStage
  collectedSources: number
  targetSources: number
}

/** queued / running 为非终态，succeeded / failed 为终态 */
export type AnalysisJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

/** 任务级错误。与 HTTP 层错误体分离，只出现在 failed 任务的快照里 */
export interface AnalysisJobError {
  code: string
  message: string
}

/**
 * 任务快照，创建与查询两个接口返回同一结构。
 * succeeded 时 result 有值；failed 时 error 有值。
 */
export interface AnalysisJob {
  jobId: string
  status: AnalysisJobStatus
  query: string
  retrievalBudget: number
  progress: AnalysisProgress
  result?: RoundtableAnalysis
  error?: AnalysisJobError
  createdAt: string
  updatedAt: string
}

/** 推荐问题的个性化模式，对应文档第 6 节的四种模式 */
export type RecommendationMode = 'personalized' | 'hot' | 'cached_hot' | 'static'

export interface QuestionRecommendation {
  title: string
  /** 知乎原问题链接，缺失时仍可用 title 启动分析 */
  url?: string
  summary?: string
  thumbnailUrl?: string
  source: 'zhihu_hot' | 'static'
  reason: string
}

export interface QuestionRecommendationResponse {
  mode: RecommendationMode
  /** 是否为登录用户的收藏个性化结果；false 不代表要隐藏推荐区 */
  personalized: boolean
  /** 后端是否具备 OAuth 能力，用于决定登录入口是否可见 */
  oauthAvailable: boolean
  fallbackReason?: string
  items: QuestionRecommendation[]
  generatedAt: string
}

/** 终态判定，轮询 Hook 用它决定是否继续请求 */
export function isTerminalJobStatus(status: AnalysisJobStatus): boolean {
  return status === 'succeeded' || status === 'failed'
}
