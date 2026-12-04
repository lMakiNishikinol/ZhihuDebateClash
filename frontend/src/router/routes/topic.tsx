import type { RouteObject } from 'react-router'
import { ArgumentMapPage } from '@/pages/ArgumentMapPage/ArgumentMapPage'
import { HomePage } from '@/pages/HomePage/HomePage'
import { RoundtablePage } from '@/pages/RoundtablePage/RoundtablePage'

/**
 * 议题域的站点路由。
 *
 * 路径设计：
 * - `/` 议题入口 + 圆桌（提问 → 加载 → 观点总览 → 观点详情，都在这个页面里）；
 * - `/topic/:topicId` 可分享的圆桌讨论页，议题文本编码在 URL 里；
 * - `/topic/:topicId/map` 观点关系页。
 *
 * 数据加载由页面在挂载时通过 Store 触发；将来需要路由级预取时再放到
 * `router/loaders/`，本文件只负责声明路径与组件。
 */
export const topicRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  { path: 'topic/:topicId', element: <RoundtablePage /> },
  { path: 'topic/:topicId/map', element: <ArgumentMapPage /> },
]
