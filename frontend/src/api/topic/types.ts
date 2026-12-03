import type { DataOrigin } from '@/types/api'

/**
 * 议题域的类型与适配器契约。
 *
 * 字段严格对齐《前后端开发任务与协作清单》第 5 节接口契约草案，
 * 该草案尚未与后端冻结；后端修改字段时同步调整本文件。
 */

/** 内容来源：预制、实时或缓存。共享类型定义在 `@/types/api`，此处重新导出。 */
export type { DataOrigin }

/** 议题类型。`article` 不能直接用于问题回答接口，展示时需区分。 */
export type TopicType = 'question' | 'article'

export interface Topic {
  id: string
  title: string
  url: string
  type: TopicType
}

/** 来源：只提供摘要与原文链接，不默认存在答主姓名或全文。 */
export interface Source {
  id: string
  url: string
  summary: string
}

/** 观点产生方式：人工归纳、AI 归纳或原摘要。 */
export type PerspectiveOrigin = 'human' | 'ai' | 'summary'

export interface Perspective {
  id: string
  label: string
  text: string
  /** 必须能在同一次响应的 `sources` 中找到。 */
  sourceIds: string[]
  origin: PerspectiveOrigin
  /** 摘要不足以支撑该观点时的说明；没有不确定性时为 `null`。 */
  uncertainty: string | null
}

/** 关系类型。 */
export type EdgeRelation = 'support' | 'challenge' | 'refine'

/** 边可信状态。`inferred` 必须显式标注不确定，不得伪装成事实。 */
export type VerificationStatus = 'verified' | 'inferred'

/**
 * 观点关系图的边。
 *
 * 注意：`edges` 是前端提案字段，**不在**当前接口契约草案内，
 * 需要与后端确认后再从服务端返回；在此之前只能由演示数据提供。
 * 由于后端尚不返回该字段，类型上按可选处理，消费方必须用 `?? []` 兜底。
 */
export interface Edge {
  from: string
  to: string
  relation: EdgeRelation
  sourceIds: string[]
  verificationStatus: VerificationStatus
}

/** 一次讨论的完整结果。`topic`、`dataOrigin`、`sources`、`perspectives`、`notice` 必填。 */
export interface Discussion {
  topic: Topic
  dataOrigin: DataOrigin
  sources: Source[]
  perspectives: Perspective[]
  /** 前端提案字段，后端未接入前可能缺失。 */
  edges?: Edge[]
  notice: string | null
}

export interface TopicListResponse {
  items: Topic[]
  dataOrigin?: DataOrigin
}

export interface HealthResponse {
  status: string
}

/**
 * 创建讨论的请求体。
 *
 * 契约要求 `presetId` 与 `questionUrl` 恰好一个非空；
 * 这里的类型只做文档约束，运行期校验由后端负责。
 */
export interface CreateDiscussionRequest {
  presetId?: string
  questionUrl?: string
}

/**
 * 议题域的数据适配器契约。
 *
 * 真实请求实现与演示数据实现都满足该接口，`@/api/topic` 按配置二选一注入，
 * 页面与 Store 只依赖这个契约，不感知数据来源。
 */
export interface TopicApi {
  getHealth: () => Promise<HealthResponse>
  getPresets: () => Promise<TopicListResponse>
  searchTopics: (query: string) => Promise<TopicListResponse>
  createDiscussion: (request: CreateDiscussionRequest) => Promise<Discussion>
}
