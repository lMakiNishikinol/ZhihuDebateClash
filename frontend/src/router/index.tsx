import { createBrowserRouter } from 'react-router'
import { MainLayout } from '@/layouts/MainLayout/MainLayout'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { fallbackRoutes } from './routes/fallback'
import { topicRoutes } from './routes/topic'

/**
 * 唯一的 Router 实例。
 *
 * 根路由承载站点主布局与统一错误页；具体业务路由按域拆分在
 * `router/routes/<domain>.tsx`，兜底与错误演示路由在 `router/routes/fallback.tsx`。
 */
export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <></>,
    children: [...topicRoutes, ...fallbackRoutes],
  },
])
