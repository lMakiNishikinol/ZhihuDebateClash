import { ApiError } from '@/api/errors'
import { demoHealthResponse, demoPresetsResponse, getDemoDiscussion } from './demoFixtures'
import type {
  CreateDiscussionRequest,
  Discussion,
  HealthResponse,
  TopicApi,
  TopicListResponse,
} from './types'

/**
 * 演示数据适配器。
 *
 * 用途：后端尚未就绪、或未配置 `VITE_USE_MOCK_API=false` 时，
 * 让页面能在「加载 → 讨论 → 选观点 → 看来源」的完整链路上跑通。
 *
 * 约束：
 * - 不做任何网络请求，不读取环境变量里的密钥；
 * - 失败路径与真实适配器一致，同样抛 `ApiError`，页面不需要区分两者；
 * - 返回内容全部来自 `./demoFixtures`，并保留 `dataOrigin: 'preset'`。
 */

/** 演示延迟，用于让加载态可被观察到；传 0 可加快测试。 */
const DEFAULT_LATENCY_MS = 220

function delay(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export function createDemoTopicApi(latencyMs: number = DEFAULT_LATENCY_MS): TopicApi {
  return {
    async getHealth(): Promise<HealthResponse> {
      await delay(latencyMs)
      return demoHealthResponse
    },

    async getPresets(): Promise<TopicListResponse> {
      await delay(latencyMs)
      return demoPresetsResponse
    },

    async searchTopics(query: string): Promise<TopicListResponse> {
      await delay(latencyMs)

      const keyword = query.trim()
      if (!keyword) {
        throw new ApiError('INVALID_INPUT', '搜索关键词不能为空。')
      }

      const items = demoPresetsResponse.items.filter((topic) =>
        topic.title.toLowerCase().includes(keyword.toLowerCase()),
      )

      return { items, dataOrigin: 'preset' }
    },

    async createDiscussion(request: CreateDiscussionRequest): Promise<Discussion> {
      await delay(latencyMs)

      const presetId = request.presetId?.trim()
      if (!presetId) {
        throw new ApiError('INVALID_INPUT', '演示模式只支持按预制议题 ID 创建讨论。')
      }

      const discussion = getDemoDiscussion(presetId)
      if (!discussion) {
        throw new ApiError('PRESET_NOT_FOUND', '预制议题不存在。')
      }

      return discussion
    },
  }
}

/** 演示模式下默认使用的适配器。 */
export const demoTopicApi: TopicApi = createDemoTopicApi()
