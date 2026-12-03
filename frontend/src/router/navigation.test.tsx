import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { fallbackRoutes } from './routes/fallback'
import { topicRoutes } from './routes/topic'

/**
 * 把数据适配器固定成替身。
 *
 * 页面与 Store 走 `@/api/topic` 的装配入口，若不在这里替换，
 * 开发者本地建了 `.env.local`（`VITE_USE_MOCK_API=false`）后测试会去打真实接口。
 */
vi.mock('@/api/topic', () => ({
  topicApi: {
    getHealth: async () => ({ status: 'ok' }),
    getPresets: async () => ({
      items: [
        {
          id: 'demo-ai-junior-dev',
          title: 'AI 编程助手普及后，初级开发者还需要从零写业务代码吗？',
          url: 'https://www.zhihu.com/question/0000000001',
          type: 'question',
        },
      ],
      dataOrigin: 'preset',
    }),
    searchTopics: async () => ({ items: [], dataOrigin: 'preset' }),
    createDiscussion: async () => ({
      topic: {
        id: 'demo-ai-junior-dev',
        title: 'AI 编程助手普及后，初级开发者还需要从零写业务代码吗？',
        url: 'https://www.zhihu.com/question/0000000001',
        type: 'question',
      },
      dataOrigin: 'preset',
      sources: [
        {
          id: 's-1',
          url: 'https://www.zhihu.com/question/0000000001/answer/0000000011',
          summary: '测试来源摘要：工具降低了实现门槛。',
        },
        {
          id: 's-2',
          url: 'https://www.zhihu.com/question/0000000001/answer/0000000012',
          summary: '测试来源摘要：岗位产出结构会变化。',
        },
      ],
      perspectives: [
        {
          id: 'p-1',
          label: '门槛下降，判断力变贵',
          text: '实现成本下降，判断成本上升。',
          sourceIds: ['s-1'],
          origin: 'human',
          uncertainty: null,
        },
        {
          id: 'p-2',
          label: '岗位结构变化',
          text: '岗位内容先于岗位数量发生变化。',
          sourceIds: ['s-2'],
          origin: 'ai',
          uncertainty: null,
        },
      ],
      edges: [],
      notice: null,
    }),
  },
}))

afterEach(() => {
  cleanup()
})

/**
 * 路由级联调测试：用内存路由跑通「议题入口 → 圆桌讨论 → 选观点 → 看来源」。
 * 数据由上面的替身提供，不依赖后端，也不依赖本地 `.env` 配置。
 */
function renderApp(initialPath: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        errorElement: <ErrorPage />,
        hydrateFallbackElement: <></>,
        children: [...topicRoutes, ...fallbackRoutes],
      },
    ],
    { initialEntries: [initialPath] },
  )

  return render(<RouterProvider router={router} />)
}

describe('站点路由', () => {
  it('从议题入口进入讨论页，切换观点后能看到对应来源', async () => {
    renderApp('/')

    const topicLink = await screen.findByText(
      'AI 编程助手普及后，初级开发者还需要从零写业务代码吗？',
    )
    fireEvent.click(topicLink)

    // 讨论页默认选中第一条观点，并展示数据来源标注。
    expect(await screen.findByRole('heading', { name: '门槛下降，判断力变贵' })).toBeDefined()
    expect(screen.getByText('演示数据')).toBeDefined()
    expect(screen.getByText('测试来源摘要：工具降低了实现门槛。')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /岗位结构变化/ }))

    expect(await screen.findByText('测试来源摘要：岗位产出结构会变化。')).toBeDefined()
  })

  it('未匹配路径渲染 404 错误页而不是空白', async () => {
    renderApp('/not-a-real-page')

    expect(await screen.findByText('页面未找到')).toBeDefined()
    expect(screen.getByRole('link', { name: '返回议题入口' })).toBeDefined()
  })
})
