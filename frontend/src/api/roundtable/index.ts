import { env } from '@/config/env'
import { demoRoundtableApi } from './demoRoundtableApi'
import { httpRoundtableApi } from './roundtableApi'
import type { RoundtableApi } from './types'

/**
 * 圆桌后端适配器的装配点。
 *
 * 默认使用真实后端（`VITE_USE_MOCK_API` 默认 false，开发环境由 Vite 把
 * `/api` 反代到 http://127.0.0.1:8787）。后端未启动时可以临时开启
 * `VITE_USE_MOCK_API=true` 使用离线演示数据。
 */
export const roundtableApi: RoundtableApi = env.useMockApi ? demoRoundtableApi : httpRoundtableApi
