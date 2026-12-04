import type { DataOrigin } from '@/types/api'

/**
 * 页面展示用的议题域模型。
 *
 * 这是「视图模型」：后端的 DTO（`@/api/roundtable/types`）由
 * `./adapter.ts` 映射成这里更窄的结构，页面只依赖本文件。
 *
 * 本轮只换数据层、页面结构暂不改，因此这里的形状仍是
 * `Topic / Perspective / Discussion` 这一套；后端新增的
 * 子观点、论据、条件与风险暂时不进入视图模型。
 */

export type { DataOrigin }

export type TopicType = 'question'

/** 议题：`id` 承载经过 URL 编码的提问文本，用于 `/topic/:topicId` 路由。 */
export interface Topic {
  id: string
  title: string
  /** 知乎原问题链接；推荐接口未返回时为 null。 */
  url: string | null
  type: TopicType
}

/** 来源：只提供摘要与原文链接。 */
export interface Source {
  id: string
  url: string
  summary: string
}

/** 观点产生方式。后端只做 AI 归纳，因此目前只会出现 `ai`。 */
export type PerspectiveOrigin = 'human' | 'ai' | 'summary'

export interface Perspective {
  id: string
  label: string
  text: string
  /** 必须能在同一次响应的 `sources` 中找到。 */
  sourceIds: string[]
  origin: PerspectiveOrigin
  /** 置信度不足时的说明；没有不确定性时为 `null`。 */
  uncertainty: string | null
}

/** 关系类型。后端目前不提供观点关系，`edges` 恒为空数组。 */
export type EdgeRelation = 'support' | 'challenge' | 'refine'

export type VerificationStatus = 'verified' | 'inferred'

export interface Edge {
  from: string
  to: string
  relation: EdgeRelation
  sourceIds: string[]
  verificationStatus: VerificationStatus
}

/** 一次分析的展示结果。 */
export interface Discussion {
  topic: Topic
  dataOrigin: DataOrigin
  sources: Source[]
  perspectives: Perspective[]
  /** 后端不提供关系数据；保留字段是为了页面结构与后续扩展。 */
  edges?: Edge[]
  notice: string | null
}

/** 推荐问题列表的展示结构。 */
export interface RecommendedTopics {
  topics: Topic[]
  origin: DataOrigin | null
  /** 后端是否配置了知乎 OAuth；为 false 时页面不显示登录入口。 */
  oauthAvailable: boolean
}

export interface RequestOptions {
  signal?: AbortSignal
}

/**
 * 议题域的视图适配器契约。
 *
 * 实现方负责把后端的推荐问题与异步分析任务包装成页面能直接用的结构，
 * 页面与 Store 不感知轮询、任务状态或 URL 编码细节。
 */
export interface TopicApi {
  getRecommendedTopics: (
    options?: { limit?: number } & RequestOptions,
  ) => Promise<RecommendedTopics>
  analyzeTopic: (topicId: string, options?: RequestOptions) => Promise<Discussion>
}
