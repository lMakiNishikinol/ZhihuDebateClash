import type {
  AnalysisJobDTO,
  AnalysisJobStage,
  AnalysisJobStatus,
  HealthDTO,
  RecommendationMode,
  RecommendationResultDTO,
  RoundtableAnalysisDTO,
  SourceDTO,
} from './types'

/**
 * 后端响应的结构校验。
 *
 * 目的：反向代理回退成 HTML、后端字段改名、老版本后端缺字段时，
 * 能在适配器边界转成可读错误，而不是让页面渲染出半截数据。
 * 校验只做「结构是否可用」的判断，不修改数据。
 */

const ANALYSIS_MODES = ['mock', 'live', 'fallback'] as const
const JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed'] as const
const JOB_STAGES = ['queued', 'searching', 'collecting_answers', 'analyzing'] as const
const RECOMMENDATION_MODES = ['personalized', 'hot', 'cached_hot', 'static'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => isString(item))
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function oneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

export function isHealth(value: unknown): value is HealthDTO {
  if (!isRecord(value)) return false
  return (
    typeof value.ok === 'boolean' && isString(value.version) && typeof value.mockMode === 'boolean'
  )
}

export function isRecommendationResult(value: unknown): value is RecommendationResultDTO {
  if (!isRecord(value)) return false
  if (!oneOf(RECOMMENDATION_MODES, value.mode)) return false
  if (typeof value.personalized !== 'boolean') return false
  if (typeof value.oauthAvailable !== 'boolean') return false
  if (!Array.isArray(value.items)) return false
  if (!isString(value.generatedAt)) return false
  if (value.fallbackReason !== undefined && !isString(value.fallbackReason)) return false

  return value.items.every((item) => {
    if (!isRecord(item)) return false
    if (!isNonEmptyString(item.title)) return false
    if (!isString(item.reason)) return false
    if (item.url !== undefined && !isString(item.url)) return false
    return item.source === 'zhihu_hot' || item.source === 'static'
  })
}

function isSource(value: unknown): value is SourceDTO {
  return (
    isRecord(value) &&
    isNonEmptyString(value.id) &&
    isString(value.title) &&
    isString(value.url) &&
    isString(value.excerpt)
  )
}

function isConfidence(value: unknown): boolean {
  return isNumber(value) && value >= 0 && value <= 1
}

function isSubViewpoint(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!isNonEmptyString(value.id) || !isString(value.label) || !isString(value.summary))
    return false
  if (!Array.isArray(value.arguments) || !value.arguments.every(isArgument)) return false
  if (!isStringArray(value.conditions) || !isStringArray(value.risks)) return false
  if (!isStringArray(value.sourceIds)) return false
  return isConfidence(value.confidence)
}

function isArgument(value: unknown): boolean {
  return isRecord(value) && isString(value.text) && isStringArray(value.sourceIds)
}

function isViewpoint(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!isNonEmptyString(value.id) || !isString(value.label) || !isString(value.summary))
    return false
  if (!Array.isArray(value.subViewpoints) || !value.subViewpoints.every(isSubViewpoint))
    return false
  if (!isStringArray(value.sourceIds)) return false
  return isConfidence(value.confidence)
}

/**
 * 校验一次分析结果。
 *
 * 除字段类型外，还要求观点、子观点、论据引用的 `sourceIds` 都能在
 * 同一次响应的 `sources` 中找到——引用不存在的来源会让页面展示无法追溯的内容。
 */
export function isRoundtableAnalysis(value: unknown): value is RoundtableAnalysisDTO {
  if (!isRecord(value)) return false
  if (!isNonEmptyString(value.sessionId)) return false
  if (!oneOf(ANALYSIS_MODES, value.mode)) return false
  if (!isRecord(value.topic) || !isString(value.topic.query)) return false
  if (!isString(value.summary)) return false
  if (!Array.isArray(value.viewpoints) || !value.viewpoints.every(isViewpoint)) return false
  if (!Array.isArray(value.sources) || !value.sources.every(isSource)) return false
  if (!isStringArray(value.warnings)) return false
  if (!isString(value.generatedAt)) return false
  if (!isRecord(value.retrieval)) return false
  if (!isNumber(value.retrieval.requestedBudget)) return false
  if (!isNumber(value.retrieval.collectedSources)) return false
  if (typeof value.retrieval.providerLimitApplied !== 'boolean') return false

  const sourceIds = new Set(
    value.sources.map((source) => (isRecord(source) ? String(source.id) : '')),
  )

  const referencesResolve = (ids: unknown): boolean =>
    isStringArray(ids) && ids.every((id) => sourceIds.has(id))

  return value.viewpoints.every((viewpoint) => {
    if (!isRecord(viewpoint)) return false
    if (!referencesResolve(viewpoint.sourceIds)) return false
    if (!Array.isArray(viewpoint.subViewpoints)) return false

    return viewpoint.subViewpoints.every((sub) => {
      if (!isRecord(sub)) return false
      if (!referencesResolve(sub.sourceIds)) return false
      if (!Array.isArray(sub.arguments)) return false
      return sub.arguments.every((arg) => isRecord(arg) && referencesResolve(arg.sourceIds))
    })
  })
}

export function isAnalysisJob(value: unknown): value is AnalysisJobDTO {
  if (!isRecord(value)) return false
  if (!isNonEmptyString(value.jobId)) return false
  if (!oneOf(JOB_STATUSES, value.status)) return false
  if (!isString(value.query)) return false
  if (!isString(value.createdAt) || !isString(value.updatedAt)) return false
  if (!isRecord(value.progress)) return false
  if (!oneOf(JOB_STAGES, value.progress.stage)) return false
  if (!isNumber(value.progress.collectedSources) || !isNumber(value.progress.targetSources)) {
    return false
  }

  if (value.status === 'succeeded' && !isRoundtableAnalysis(value.result)) return false

  if (value.status === 'failed') {
    if (!isRecord(value.error)) return false
    if (!isNonEmptyString(value.error.code) || !isString(value.error.message)) return false
  }

  return true
}

export type { AnalysisJobStage, AnalysisJobStatus, RecommendationMode }
