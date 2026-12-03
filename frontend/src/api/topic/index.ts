import { env } from '@/config/env'
import { demoTopicApi } from './demoTopicApi'
import { httpTopicApi } from './topicApi'
import type { TopicApi } from './types'

/**
 * 议题域数据适配器的装配点。
 *
 * 页面与 Store 一律从这里导入 `topicApi`，由配置决定使用
 * 真实请求实现还是演示数据实现，业务代码不感知数据来源。
 *
 * 说明：演示实现会随产物一起打包（演示模式在构建产物里也可能开启，
 * 见 `deploy/nginx.conf` 对 `/api` 的处理），其体积仅为几 KB 静态数据。
 */
export const topicApi: TopicApi = env.useMockApi ? demoTopicApi : httpTopicApi
