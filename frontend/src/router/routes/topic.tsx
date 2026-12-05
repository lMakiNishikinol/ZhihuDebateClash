import { Suspense, lazy } from 'react'
import type { RouteObject } from 'react-router'

/**
 * 路由级懒加载。
 *
 * 大厅、提问、房间各自一个 chunk：首屏只下载大厅，进房间才拉房间那份
 * （房间含罗盘 SVG 与舞台样式，是最大的一块）。
 * 这里不用 `lazy` 的默认导出约定，统一取具名导出，避免每个页面多写一个 default。
 */
const LobbyPage = lazy(async () => {
  const module = await import('@/pages/LobbyPage/LobbyPage')
  return { default: module.LobbyPage }
})

const AskPage = lazy(async () => {
  const module = await import('@/pages/AskPage/AskPage')
  return { default: module.AskPage }
})

const RoomPage = lazy(async () => {
  const module = await import('@/pages/RoomPage/RoomPage')
  return { default: module.RoomPage }
})

/** 页面加载期的占位：保持版式不跳，读屏也有交代。 */
function RouteFallback() {
  return (
    <div role="status" aria-busy="true">
      <nav aria-label="主导航" />
      <h1 className="sr-only">正在准备页面</h1>
      <div className="route-fallback">正在准备这一页…</div>
      <footer aria-hidden="true" />
    </div>
  )
}

function withSuspense(element: React.ReactNode) {
  return <Suspense fallback={<RouteFallback />}>{element}</Suspense>
}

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
  { index: true, element: withSuspense(<LobbyPage />) },
  { path: 'ask', element: withSuspense(<AskPage />) },
  { path: 'topic/:topicId', element: withSuspense(<RoomPage />) },
  { path: 'topic/:topicId/:viewpointId', element: withSuspense(<RoomPage />) },
]
