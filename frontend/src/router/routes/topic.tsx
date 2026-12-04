import type { RouteObject } from 'react-router'
import { ArgumentPage } from '@/pages/ArgumentPage/ArgumentPage'
import { HomePage } from '@/pages/HomePage/HomePage'

/**
 * 站点路由，与 PM 原型的两个页面一一对应：
 * - `/` 首页：输入问题或从热榜里挑一个；
 * - `/topic/:topicId` 论证页：命题、论证地图与三列理由。
 *
 * `/topic/:topicId/map` 是旧链接的别名，渲染同一个论证页——原型把「地图」和
 * 「当前这一步」放在同一屏，不再有独立的关系图页。
 */
export const topicRoutes: RouteObject[] = [
  { index: true, element: <HomePage /> },
  { path: 'topic/:topicId', element: <ArgumentPage /> },
  { path: 'topic/:topicId/map', element: <ArgumentPage /> },
]
