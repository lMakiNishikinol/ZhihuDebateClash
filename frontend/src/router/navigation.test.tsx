import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { fallbackRoutes } from './routes/fallback'
import { topicRoutes } from './routes/topic'

const QUESTION = '大学毕业后应该考研还是工作？'

/**
 * 把议题域适配器固定成替身。
 *
 * 页面与 Store 走 `@/api/topic` 的装配点，若不在这里替换，
 * 开发者本地连了真后端后测试会真的发请求与轮询。
 */
vi.mock('@/api/topic', () => ({
  topicApi: {
    getRecommendedTopics: async () => ({
      topics: [
        {
          id: encodeURIComponent('大学毕业后应该考研还是工作？'),
          title: '大学毕业后应该考研还是工作？',
          url: null,
          type: 'question',
        },
      ],
      origin: 'live',
      oauthAvailable: false,
    }),
    analyzeTopic: async () => ({
      topic: {
        id: encodeURIComponent('大学毕业后应该考研还是工作？'),
        title: '大学毕业后应该考研还是工作？',
        url: null,
        type: 'question',
      },
      dataOrigin: 'live',
      sources: [
        {
          id: 'src-1',
          url: 'https://www.zhihu.com/question/0000000001/answer/11',
          summary: '测试来源摘要：学历是筛选器。',
        },
        {
          id: 'src-2',
          url: 'https://www.zhihu.com/question/0000000002/answer/21',
          summary: '测试来源摘要：工作后再深造更高效。',
        },
      ],
      perspectives: [
        {
          id: 'vp-1',
          label: '先补齐门槛再进入',
          text: '目标岗位设置学历门槛时，读研直接解除限制。',
          sourceIds: ['src-1'],
          origin: 'ai',
          uncertainty: null,
        },
        {
          id: 'vp-2',
          label: '先工作再回炉',
          text: '带着真实问题回学校，选题质量更高。',
          sourceIds: ['src-2'],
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
 * 路由级联调测试：用内存路由跑通「推荐问题 → 分析结果 → 切观点 → 看来源」。
 * 数据由上面的替身提供，不依赖后端。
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

    const topicLink = await screen.findByText(QUESTION)
    fireEvent.click(topicLink)

    // 讨论页默认选中第一条观点，并展示来源标注与来源摘要。
    expect(await screen.findByRole('heading', { name: '先补齐门槛再进入' })).toBeDefined()
    expect(screen.getByText('实时数据')).toBeDefined()
    expect(screen.getByText('测试来源摘要：学历是筛选器。')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /先工作再回炉/ }))

    expect(await screen.findByText('测试来源摘要：工作后再深造更高效。')).toBeDefined()
  })

  it('未匹配路径渲染 404 错误页而不是空白', async () => {
    renderApp('/not-a-real-page')

    expect(await screen.findByText('页面未找到')).toBeDefined()
    expect(screen.getByRole('link', { name: '返回议题入口' })).toBeDefined()
  })
})
