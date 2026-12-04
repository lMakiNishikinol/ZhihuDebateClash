import type { RouteObject } from 'react-router'
import { AskPage } from '@/pages/AskPage/AskPage'
import { LobbyPage } from '@/pages/LobbyPage/LobbyPage'
import { RoomPage } from '@/pages/RoomPage/RoomPage'

/**
 * 站点路由，与圆桌递进原型对齐：
 * - `/` 大厅长廊：滚动探索，点桌进入；
 * - `/ask` 提问页：大厅顶栏进入，不打断长廊；
 * - `/topic/:topicId` 圆桌房间第 1 层（主观点）；
 * - `/topic/:topicId/:viewpointId` 第 2 层（该观点下的子观点）。
 *
 * 层级放 URL 是有意的：可以分享、可以后退，`上一级` 就是退一层。
 */
export const topicRoutes: RouteObject[] = [
  { index: true, element: <LobbyPage /> },
  { path: 'ask', element: <AskPage /> },
  { path: 'topic/:topicId', element: <RoomPage /> },
  { path: 'topic/:topicId/:viewpointId', element: <RoomPage /> },
]
