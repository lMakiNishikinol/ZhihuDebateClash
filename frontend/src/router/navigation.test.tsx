import { cleanup, render, screen } from '@testing-library/react'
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
 * 「推荐 → 提问 → 分析 → 观点总览 → 观点详情」和失败/404 的表现。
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
  it('首页渲染提问入口，推荐接口失败时给出本地备用议题', async () => {
    api.getQuestionRecommendations.mockRejectedValue(new Error('网络不可用'))

    renderAt('/')

    expect(screen.getByRole('heading', { level: 1, name: /今天，想把什么问题/ })).toBeTruthy()
    expect(screen.getByLabelText(/搜索议题/)).toBeTruthy()

    expect(await screen.findByText('本地备用议题 · 非实时')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /大学毕业后/ }).length).toBeGreaterThan(0)
  })

  it('圆桌地址会用同一个问题重新分析，并渲染观点总览与依据', async () => {
    const query = '大学毕业后应该考研还是工作？'
    api.createAnalysisJob.mockResolvedValue(succeededJob(query))

    renderAt(`/topic/${encodeURIComponent(query)}`)

    expect(await screen.findByRole('heading', { level: 1, name: query })).toBeTruthy()
    expect(screen.getByRole('region', { name: '在场的观点' })).toBeTruthy()
    expect(screen.getByRole('region', { name: '圆桌观点场景' })).toBeTruthy()
    // 观点短名同时出现在圆桌气泡和总览列表里，两边都应渲染出来
    expect(screen.getAllByText('优先考研').length).toBeGreaterThanOrEqual(2)
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
  })

  it('观点关系页如实说明没有关系数据，不画假连线', async () => {
    const query = '大学毕业后应该考研还是工作？'
    api.createAnalysisJob.mockResolvedValue(succeededJob(query))

    renderAt(`/topic/${encodeURIComponent(query)}/map`)

    expect(await screen.findByRole('heading', { level: 1, name: '观点关系' })).toBeTruthy()
    expect(await screen.findByText('当前没有已验证的观点关系')).toBeTruthy()
    expect(screen.queryByRole('img', { name: /关系/ })).toBeNull()
  })

  it('未匹配路径走 404 错误页', async () => {
    renderAt('/definitely-not-a-route')

    expect(await screen.findByRole('heading', { level: 1, name: '页面未找到' })).toBeTruthy()
  })
})
