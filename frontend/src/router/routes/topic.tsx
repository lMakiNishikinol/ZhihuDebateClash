import type { RouteObject } from 'react-router'
import { ArgumentMapPage } from '@/pages/ArgumentMapPage/ArgumentMapPage'
import { RoundtablePage } from '@/pages/RoundtablePage/RoundtablePage'
import { TopicPage } from '@/pages/TopicPage/TopicPage'

/**
 * 议题域的站点路由。
 *
 * 路径设计：
 * - `/` 议题入口；
 * - `/topic/:topicId` 圆桌讨论；
 * - `/topic/:topicId/map` 观点关系图。
 *
 * 复杂数据加载将来放在 `router/loaders/`，路由提交放在 `router/actions/`；
 * 当前骨架由页面在挂载时调用 Store，页面自身管理加载与错误状态。
 */
export const topicRoutes: RouteObject[] = [
  { index: true, element: <TopicPage /> },
  { path: 'topic/:topicId', element: <RoundtablePage /> },
  { path: 'topic/:topicId/map', element: <ArgumentMapPage /> },
]
