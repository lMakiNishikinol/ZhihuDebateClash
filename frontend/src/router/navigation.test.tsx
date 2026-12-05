import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import { ThemeProvider } from '@/hooks/useTheme'
import { MainLayout } from '@/layouts/MainLayout/MainLayout'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { mockAnalysis } from '@/testing/fixtures/roundtableFixtures'
import { fallbackRoutes } from './routes/fallback'
import { topicRoutes } from './routes/topic'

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

const QUERY = '大学毕业后应该考研还是工作？'

beforeEach(() => {
  useTopicStore.getState().reset()
  api.getQuestionRecommendations.mockReset().mockResolvedValue({
    mode: 'static',
    personalized: false,
    oauthAvailable: false,
    items: [{ title: QUERY, source: 'static', reason: '热门讨论示例' }],
    generatedAt: '2026-12-04T10:00:00.000Z',
  })
  api.createAnalysisJob.mockReset().mockResolvedValue(succeededJob(QUERY))
  api.getAnalysisJob.mockReset()
  api.getZhihuSession.mockReset().mockResolvedValue(null)
  api.logoutZhihuUser.mockReset().mockResolvedValue(undefined)
})

afterEach(() => {
  cleanup()
})

describe('圆桌递进路由', () => {
  it('大厅渲染标题、主导航，并把议题排成长廊里的桌子', async () => {
    renderAt('/')

    expect(await screen.findByRole('heading', { level: 1, name: '走进观点的大厅' })).toBeTruthy()
    expect(screen.getByRole('navigation', { name: '主导航' })).toBeTruthy()

    const table = await screen.findByRole('link', { name: `进入圆桌：${QUERY}` })
    expect(table.getAttribute('href')).toBe(`/topic/${encodeURIComponent(QUERY)}`)
  })

  it('推荐接口不可用时不白屏，空桌与提问入口仍在', async () => {
    api.getQuestionRecommendations.mockRejectedValue(new ApiError('NETWORK_ERROR', '离线'))

    renderAt('/')

    // 议题列表为空，但长廊与提问入口都还在，用户不至于卡死
    expect(await screen.findByRole('heading', { level: 1, name: '走进观点的大厅' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /说说你想问的/ })).toBeTruthy()
    expect(await screen.findByRole('alert')).toBeTruthy()
  })

  it('推荐接口出错时给「重新获取 / 去提问」两个出口', async () => {
    api.getQuestionRecommendations.mockRejectedValue(
      new ApiError('NETWORK_ERROR', '无法连接服务器'),
    )

    renderAt('/')

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: '重新获取' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '去提问' })).toBeTruthy()
  })

  it('提问页可以直接提交一个问题', async () => {
    renderAt('/ask')

    expect(
      await screen.findByRole('heading', { level: 1, name: '把你想问的，放上圆桌' }),
    ).toBeTruthy()
    expect(screen.getByLabelText('争议性问题')).toBeTruthy()
  })

  it('房间第 1 层用同一个问题重新分析，并给出展开子观点的入口', async () => {
    renderAt(`/topic/${encodeURIComponent(QUERY)}`)

    expect(await screen.findByRole('heading', { level: 1, name: QUERY })).toBeTruthy()
    expect(screen.getByRole('complementary', { name: '观点档案' })).toBeTruthy()
    expect(screen.getByRole('complementary', { name: '观点导航' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: /展开 \d+ 个子观点/ }).length).toBeGreaterThan(0)
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
  })

  it('点罗盘色块会直接换到那一层，档案跟着切', async () => {
    const router = renderAt(`/topic/${encodeURIComponent(QUERY)}`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    // 色块现在是链接语义：点了就换层，不再只是高亮
    const sectors = screen.getAllByRole('link', { name: /，/ })
    expect(sectors.length).toBeGreaterThan(0)
    fireEvent.click(sectors[0]!)

    expect(await screen.findByText(/第 2 层 · .+ 的子观点/)).toBeTruthy()
    expect(decodeURIComponent(router.state.location.pathname)).toBe(`/topic/${QUERY}/v1`)
    // 左栏跟着换成这一层的观点
    expect(screen.getByRole('complementary', { name: '观点档案' })).toBeTruthy()
  })

  it('左栏讲述者与右栏观点列表都是链接，点了能直接换观点', async () => {
    renderAt(`/topic/${encodeURIComponent(QUERY)}`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    // 左栏：讲述者头像 + 观点名整块可点，指向这个观点自己那一层
    const speaker = await screen.findByRole('link', { name: /查看观点：/ })
    expect(speaker.getAttribute('href')).toBe(`/topic/${encodeURIComponent(QUERY)}/v1`)

    // 右栏：当前桌的观点每条都是链接，不用先选中再翻
    const branches = screen.getAllByRole('link', { name: /进入观点：/ })
    expect(branches.length).toBeGreaterThan(0)
    expect(branches[0]!.getAttribute('href')).toMatch(/^\/topic\/[^/]+\/[^/]+$/)
  })

  it('第 2 层换入子观点，并能退回主观点', async () => {
    renderAt(`/topic/${encodeURIComponent(QUERY)}/v1`)

    expect(await screen.findByText(/第 2 层 · .+ 的子观点/)).toBeTruthy()
    expect(screen.getByRole('link', { name: '← 回到主观点' })).toBeTruthy()
  })

  it('窄屏下两侧栏默认收起，点开一个另一边让位', async () => {
    const original = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: query.includes('1024'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia

    try {
      renderAt(`/topic/${encodeURIComponent(QUERY)}`)
      await screen.findByRole('heading', { level: 1, name: QUERY })

      // 窄屏是抽屉式：舞台先拿满宽度
      expect(screen.queryByRole('complementary', { name: '观点档案' })).toBeNull()
      expect(screen.queryByRole('complementary', { name: '观点导航' })).toBeNull()

      fireEvent.click(screen.getByRole('button', { name: '观点档案' }))
      expect(await screen.findByRole('complementary', { name: '观点档案' })).toBeTruthy()

      fireEvent.click(screen.getByRole('button', { name: '讨论导航' }))
      expect(await screen.findByRole('complementary', { name: '观点导航' })).toBeTruthy()
      expect(screen.queryByRole('complementary', { name: '观点档案' })).toBeNull()
    } finally {
      window.matchMedia = original
    }
  })

  it('左栏能在观点与看山对话之间切换，对话只存在 session 里', async () => {
    window.sessionStorage.clear()
    renderAt(`/topic/${encodeURIComponent(QUERY)}`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    fireEvent.click(screen.getByRole('tab', { name: '看山对话' }))
    const input = await screen.findByLabelText('对看山说')
    fireEvent.change(input, { target: { value: '依据是什么？' } })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    expect(await screen.findByText('依据是什么？')).toBeTruthy()
    expect(window.sessionStorage.getItem(`kanshan-chat:${QUERY}`)).toContain('依据是什么')

    fireEvent.click(screen.getByRole('tab', { name: '查看观点' }))
    expect(screen.queryByLabelText('对看山说')).toBeNull()
  })

  it('罗盘中心点一下回到议题全景（第 1 层）', async () => {
    const router = renderAt(`/topic/${encodeURIComponent(QUERY)}/v1`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    const center = await screen.findByRole('link', { name: /回到议题全景/ })
    expect(decodeURIComponent(center.getAttribute('data-href') ?? '')).toBe(`/topic/${QUERY}`)

    fireEvent.click(center)
    expect(await screen.findByRole('heading', { level: 1, name: QUERY })).toBeTruthy()
    expect(decodeURIComponent(router.state.location.pathname)).toBe(`/topic/${QUERY}`)
  })

  it('未匹配路径走 404 错误页', async () => {
    renderAt('/definitely-not-a-route')

    expect(await screen.findByRole('heading', { level: 1, name: '页面未找到' })).toBeTruthy()
  })
})
