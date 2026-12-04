import { roundtableApi } from '@/api/roundtable'
import { createTopicApi } from './adapter'
import type { TopicApi } from './types'

/**
 * 议题域视图适配器的装配点。
 *
 * 页面与 Store 一律从这里导入 `topicApi`：
 * 底层是真实后端还是离线演示数据，由 `@/api/roundtable` 按配置决定，
 * 映射逻辑（`./adapter.ts`）在两种模式下完全一致。
 */
export const topicApi: TopicApi = createTopicApi(roundtableApi)
