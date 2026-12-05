import { data } from 'react-router'
import type { RouteObject } from 'react-router'
import { env } from '@/config/env'

/**
 * 兜底路由。
 *
 * 未匹配路径统一抛 404，由根路由的 `errorElement` 接管并渲染错误页，
 * 不单独写一个「未找到」页面，避免错误表现出现两套。
 */
const notFoundRoute: RouteObject = {
  path: '*',
  element: <></>,
  loader: () => {
    throw data(null, { status: 404 })
  },
}

/** 仅在开发环境注册的错误演示路由，用于验证错误页而不必人为制造故障。 */
const errorDemoRoute: RouteObject = {
  path: 'throw',
  element: <></>,
  loader: () => {
    throw data({ code: 'DEMO_ROUTE_ERROR' }, { status: 500 })
  },
}

export const fallbackRoutes: RouteObject[] = env.isDev
  ? [errorDemoRoute, notFoundRoute]
  : [notFoundRoute]
