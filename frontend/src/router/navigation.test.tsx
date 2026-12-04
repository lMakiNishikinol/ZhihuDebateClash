import { cleanup, render, screen, within } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeProvider } from '@/hooks/useTheme'
import { MainLayout } from '@/layouts/MainLayout/MainLayout'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { mockAnalysis } from '@/testing/fixtures/roundtableFixtures'
import { fallbackRoutes } from './routes/fallback'
import { topicRoutes } from './routes/topic'

/**
 * 路由级行为测试。
 *
 * 只替换网络边界（`@/api/roundtable/roundtableApi` 与 `@/api/auth`），
 * Store、Hook、页面与转换层都跑真实代码，因此这些用例同时覆盖
 * 「热榜入口 → 论证页 → 论证地图 → 理由栏」和失败/404 的表现。
 */
const api = vi.hoisted(() => ({
  getQuestionRecommendations: vi.fn(),
  createAnalysisJob: vi.fn(),
  getAnalysisJob: vi.fn(),
  getZhihuSession: vi.fn(),
  logoutZhihuUser: vi.fn(),
}))

vi.mock('@/api/roundtable/roundtableApi', () => ({
  getQuestionRecommendations: api.getQuestionRecommendations,
  createAnalysisJob: api.createAnalysisJob,
  getAnalysisJob: api.getAnalysisJob,
}))

vi.mock('@/api/auth', () => ({
  getZhihuSession: api.getZhihuSession,
  logoutZhihuUser: api.logoutZhihuUser,
  getZhihuLoginUrl: () => '/api/auth/zhihu/start',
}))

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <MainLayout />,
        errorElement: <ErrorPage />,
        children: [...topicRoutes, ...fallbackRoutes],
      },
    ],
    { initialEntries: [path] },
  )

  render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  )
  return router
}

function succeededJob(query: string) {
  return {
    jobId: 'job_test',
    status: 'succeeded' as const,
    query,
    retrievalBudget: 30,
    progress: { stage: 'analyzing' as const, collectedSources: 3, targetSources: 30 },
    result: mockAnalysis,
    createdAt: '2026-12-04T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:05.000Z',
  }
}

beforeEach(() => {
  useTopicStore.getState().reset()
  api.getQuestionRecommendations.mockReset()
  api.createAnalysisJob.mockReset()
  api.getAnalysisJob.mockReset()
  api.getZhihuSession.mockReset().mockResolvedValue(null)
  api.logoutZhihuUser.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
})

describe('议题域路由', () => {
  it('首页照原型渲染标题与提问入口，推荐不可用时给出提示而不是空白', async () => {
    api.getQuestionRecommendations.mockRejectedValue(new Error('网络不可用'))

    renderAt('/')

    expect(screen.getByRole('heading', { level: 1, name: '一个问题，看清所有交锋' })).toBeTruthy()
    expect(screen.getByLabelText('争议问题')).toBeTruthy()
    expect(screen.getByRole('link', { name: '生成论证图' })).toBeTruthy()

    expect(
      await screen.findByText('推荐接口暂时不可用，直接在输入框里写一个问题也可以开始。'),
    ).toBeTruthy()
  })

  it('推荐可用时把热榜问题渲染成可点进论证页的行', async () => {
    api.getQuestionRecommendations.mockResolvedValue({
      mode: 'static',
      personalized: false,
      oauthAvailable: false,
      items: [
        { title: '大学毕业后，应该考研还是直接工作？', source: 'static', reason: '热门讨论示例' },
      ],
      generatedAt: '2026-12-04T10:00:00.000Z',
    })

    renderAt('/')

    const row = await screen.findByRole('link', { name: /大学毕业后，应该考研还是直接工作/ })
    expect(row.getAttribute('href')).toBe(
      `/topic/${encodeURIComponent('大学毕业后，应该考研还是直接工作？')}`,
    )
  })

  it('论证页会用同一个问题重新分析，并渲染命题、论证地图与理由栏', async () => {
    const query = '大学毕业后应该考研还是工作？'
    api.createAnalysisJob.mockResolvedValue(succeededJob(query))

    renderAt(`/topic/${encodeURIComponent(query)}`)

    expect(await screen.findByRole('heading', { level: 1, name: query })).toBeTruthy()
    expect(screen.getByText('中心命题')).toBeTruthy()

    const map = screen.getByRole('img', { name: /论证地图/ })
    expect(map.getAttribute('viewBox')).toBe('0 0 640 300')

    expect(screen.getByRole('heading', { level: 2, name: '选择一条理由' })).toBeTruthy()
    // 理由卡片的可访问名由「AI 提取」徽标 + 理由文本组成；地图上的理由点
    // 只用「选择理由：…」作标签，用带上徽标的正则把两者分开。
    const card = screen.getByRole('button', { name: /AI 提取.*筛选条件/ })
    expect(within(card).getByText('AI 提取')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /来源/ }).length).toBeGreaterThan(0)
    // 三列立场按原型用 viewpoint.label 作表头
    expect(screen.getAllByText('优先考研').length).toBeGreaterThan(0)
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
  })

  it('旧的 /map 链接仍落到同一个论证页', async () => {
    const query = '大学毕业后应该考研还是工作？'
    api.createAnalysisJob.mockResolvedValue(succeededJob(query))

    renderAt(`/topic/${encodeURIComponent(query)}/map`)

    expect(await screen.findByRole('heading', { level: 1, name: query })).toBeTruthy()
    expect(screen.getByRole('img', { name: /论证地图/ })).toBeTruthy()
  })

  it('未匹配路径走 404 错误页', async () => {
    renderAt('/definitely-not-a-route')

    expect(await screen.findByRole('heading', { level: 1, name: '页面未找到' })).toBeTruthy()
  })
})
