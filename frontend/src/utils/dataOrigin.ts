import type { DataOrigin, EdgeRelation, PerspectiveOrigin, VerificationStatus } from '@/types/api'

/** 数据来源的中文标注。预制内容必须能被一眼识别，不能伪装成实时数据。 */
export const DATA_ORIGIN_TEXT: Record<DataOrigin, { label: string; description: string }> = {
  preset: {
    label: '演示数据',
    description: '内容为预制示例，观点由人工或 AI 归纳，不代表知乎全部观点。',
  },
  live: {
    label: '实时数据',
    description: '内容来自本次实时请求，来源以链接为准。',
  },
  cache: {
    label: '缓存数据',
    description: '内容来自缓存，可能不是最新结果，请以来源链接为准。',
  },
}

/** 后端未标注数据来源时的提示，不能默认当成实时或预制内容。 */
export const UNKNOWN_ORIGIN_TEXT = {
  label: '来源未标注',
  description: '接口没有标注数据来源，无法判断是实时结果还是预制内容，请以来源链接为准。',
} as const

/** 观点产生方式的标注：人工归纳、AI 归纳或原摘要。 */
export const PERSPECTIVE_ORIGIN_TEXT: Record<PerspectiveOrigin, string> = {
  human: '人工归纳',
  ai: 'AI 归纳',
  summary: '原摘要',
}

/**
 * 观点关系图的边可信状态。
 *
 * `inferred` 表示关系由推断得到，未经来源确认，展示时必须显式标为不确定。
 */
export const VERIFICATION_TEXT: Record<
  VerificationStatus,
  { label: string; certain: boolean; description: string }
> = {
  verified: {
    label: '已核实',
    certain: true,
    description: '关系有来源支撑。',
  },
  inferred: {
    label: '推断关系',
    certain: false,
    description: '关系由推断得到，尚未经来源确认，不作为事实呈现。',
  },
}

/** 观点之间的关系类型。 */
export const EDGE_RELATION_TEXT: Record<EdgeRelation, string> = {
  support: '支持',
  challenge: '反驳',
  refine: '补充',
}

/**
 * 数据来源标注。
 *
 * 传 `null` 表示接口没有标注来源：此时既不当作实时数据也不当作预制数据，
 * 而是明确提示「来源未标注」。
 */
export function describeDataOrigin(origin: DataOrigin | null): {
  label: string
  description: string
} {
  if (origin === null) return UNKNOWN_ORIGIN_TEXT
  return DATA_ORIGIN_TEXT[origin]
}

export function describeEdgeRelation(relation: EdgeRelation): string {
  return EDGE_RELATION_TEXT[relation]
}

export function describePerspectiveOrigin(origin: PerspectiveOrigin): string {
  return PERSPECTIVE_ORIGIN_TEXT[origin]
}

export function describeVerification(status: VerificationStatus): {
  label: string
  certain: boolean
  description: string
} {
  return VERIFICATION_TEXT[status]
}

/**
 * 分析结果的 `mode` 映射到数据来源。
 *
 * - `mock`：后端 MOCK_MODE=true，链路真实但内容是固定样例 → 演示数据
 * - `live`：本次实时检索 → 实时数据
 * - `fallback`：实时检索失败后降级 → 缓存数据
 */
export function analysisModeToOrigin(
  mode: 'mock' | 'live' | 'fallback' | undefined,
): DataOrigin | null {
  if (mode === 'mock') return 'preset'
  if (mode === 'live') return 'live'
  if (mode === 'fallback') return 'cache'
  return null
}

/** 推荐结果的 `mode` 映射到数据来源。`personalized` 与 `hot` 都是实时结果。 */
export function recommendationModeToOrigin(
  mode: 'personalized' | 'hot' | 'cached_hot' | 'static' | undefined,
): DataOrigin | null {
  if (mode === 'personalized' || mode === 'hot') return 'live'
  if (mode === 'cached_hot') return 'cache'
  if (mode === 'static') return 'preset'
  return null
}
