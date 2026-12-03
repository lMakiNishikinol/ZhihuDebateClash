import type { DataOrigin, Discussion, Topic, TopicListResponse } from './types'

/**
 * 接口响应的结构校验。
 *
 * 契约草案里的字段是前后端约定，但上游异常、反向代理返回 HTML 页面、
 * 后端字段改名都会让响应「看起来成功、其实不可用」。
 * 这里在适配器边界做一次结构校验，把这类问题转成可读的错误码，
 * 避免页面渲染出半截数据。
 */

const DATA_ORIGINS: readonly DataOrigin[] = ['preset', 'live', 'cache']
const TOPIC_TYPES = ['question', 'article'] as const
const PERSPECTIVE_ORIGINS = ['human', 'ai', 'summary'] as const
const EDGE_RELATIONS = ['support', 'challenge', 'refine'] as const
const VERIFICATION_STATUSES = ['verified', 'inferred'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function includesValue<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

export function isTopic(value: unknown): value is Topic {
  if (!isRecord(value)) return false

  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.title) &&
    isNonEmptyString(value.url) &&
    includesValue(TOPIC_TYPES, value.type)
  )
}

export function isTopicListResponse(value: unknown): value is TopicListResponse {
  if (!isRecord(value) || !Array.isArray(value.items)) return false
  if (value.dataOrigin !== undefined && !includesValue(DATA_ORIGINS, value.dataOrigin)) return false

  return value.items.every(isTopic)
}

function isSource(value: unknown): boolean {
  if (!isRecord(value)) return false
  return (
    isNonEmptyString(value.id) && isNonEmptyString(value.url) && typeof value.summary === 'string'
  )
}

function isPerspective(value: unknown): boolean {
  if (!isRecord(value)) return false

  return (
    isNonEmptyString(value.id) &&
    isNonEmptyString(value.label) &&
    typeof value.text === 'string' &&
    isStringArray(value.sourceIds) &&
    includesValue(PERSPECTIVE_ORIGINS, value.origin) &&
    (value.uncertainty === null || typeof value.uncertainty === 'string')
  )
}

function isEdge(value: unknown): boolean {
  if (!isRecord(value)) return false

  return (
    isNonEmptyString(value.from) &&
    isNonEmptyString(value.to) &&
    includesValue(EDGE_RELATIONS, value.relation) &&
    isStringArray(value.sourceIds) &&
    includesValue(VERIFICATION_STATUSES, value.verificationStatus)
  )
}

/**
 * 校验一次讨论响应。
 *
 * 除了字段类型，还要求每条观点的 `sourceIds` 都能在同一次响应的
 * `sources` 中找到——契约明确禁止用无法解析的来源伪造事实。
 */
export function isDiscussion(value: unknown): value is Discussion {
  if (!isRecord(value)) return false
  if (!isTopic(value.topic)) return false
  if (!includesValue(DATA_ORIGINS, value.dataOrigin)) return false
  if (!Array.isArray(value.sources) || !value.sources.every(isSource)) return false
  if (!Array.isArray(value.perspectives) || !value.perspectives.every(isPerspective)) return false
  if (value.edges !== undefined && (!Array.isArray(value.edges) || !value.edges.every(isEdge))) {
    return false
  }
  if (value.notice !== null && typeof value.notice !== 'string') return false

  const sourceIds = new Set(
    value.sources.map((source) => (isRecord(source) ? String(source.id) : '')),
  )

  return value.perspectives.every((perspective) => {
    if (!isRecord(perspective) || !isStringArray(perspective.sourceIds)) return false
    return perspective.sourceIds.every((sourceId) => sourceIds.has(sourceId))
  })
}

export function isHealthResponse(value: unknown): value is { status: string } {
  return isRecord(value) && isNonEmptyString(value.status)
}
