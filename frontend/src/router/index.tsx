import { createBrowserRouter, data } from 'react-router'
import { AboutPage } from '@/pages/AboutPage/AboutPage'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { HomePage } from '@/pages/HomePage/HomePage'

interface DemoRouteError {
  code: 'DEMO_ROUTE_ERROR'
  status: 500
}

export const router = createBrowserRouter([
  {
    path: '/',
    errorElement: <ErrorPage />,
    hydrateFallbackElement: <></>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'home', element: <HomePage /> },
      { path: 'about', element: <AboutPage /> },
      {
        path: 'throw',
        element: <></>,
        loader: () => {
          const error: DemoRouteError = { code: 'DEMO_ROUTE_ERROR', status: 500 }
          throw data(error, { status: error.status })
        },
      },
      {
        path: '*',
        element: <></>,
        loader: () => {
          throw data(null, { status: 404 })
        },
      },
    ],
  },
])
