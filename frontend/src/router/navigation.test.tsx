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
  askKanshan: vi.fn(),
  getZhihuSession: vi.fn(),
  logoutZhihuUser: vi.fn(),
}))

// 圆桌交互由路由测试验证，粒子的 Canvas 绘制在真实浏览器中验证。
vi.mock('@/components/ParticleBackground/ParticleBackground', () => ({ default: () => null }))

vi.mock('@/api/roundtable/roundtableApi', () => ({
  getQuestionRecommendations: api.getQuestionRecommendations,
  createAnalysisJob: api.createAnalysisJob,
  getAnalysisJob: api.getAnalysisJob,
}))

vi.mock('@/api/roundtable/chatApi', () => ({
  askKanshan: api.askKanshan,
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
  api.askKanshan.mockReset().mockResolvedValue({
    threadId: 'thread_test',
    answer: '这条摘要提到，先工作能更早确认方向。',
    citations: [{ sourceId: 's1', title: '示例来源', url: 'https://www.zhihu.com/answer/1' }],
    grounded: true,
    mode: 'mock',
    warnings: [],
  })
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
    expect(screen.getByRole('link', { name: /带个问题来/ })).toBeTruthy()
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

    expect(await screen.findByRole('heading', { level: 1, name: '你想聊什么？' })).toBeTruthy()
    expect(screen.getByLabelText('问题或知乎链接')).toBeTruthy()
  })

  it('进入房间先呈现全部主观点，点席位只打开自己的档案', async () => {
    const room = '/topic/' + encodeURIComponent(QUERY)
    const router = renderAt(room)
    expect(await screen.findByRole('heading', { name: '本桌观点总览' })).toBeTruthy()
    const seats = screen.getAllByRole('button', { name: /选择观点：/ })
    expect(seats).toHaveLength(3)
    expect(seats.every((seat) => seat.getAttribute('aria-pressed') === 'false')).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '选择观点：先工作' }))
    expect(await screen.findByRole('heading', { name: '先工作' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room)
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
  })

  it('罗盘进入主观点分支时显示子观点总览', async () => {
    const room = '/topic/' + encodeURIComponent(QUERY)
    const router = renderAt(room)
    await screen.findByRole('heading', { name: '本桌观点总览' })
    fireEvent.click(screen.getByRole('link', { name: /^优先考研，/ }))
    expect(await screen.findByRole('heading', { name: '优先考研 · 子观点总览' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room + '/v1')
  })

  it('同层树节点与右栏列表只选观点', async () => {
    const room = '/topic/' + encodeURIComponent(QUERY)
    const router = renderAt(room)
    await screen.findByRole('heading', { name: '本桌观点总览' })
    // 观点列表现在只在「子观点树」里，罗盘页换成相关贴子
    fireEvent.click(screen.getByRole('button', { name: '子观点树' }))
    fireEvent.click(screen.getByRole('button', { name: '查看档案：视情况' }))
    expect(await screen.findByRole('heading', { name: '视情况' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^先工作\s*1$/ }))
    expect(await screen.findByRole('heading', { name: '先工作' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room)
  })

  it('罗盘直达非首个子观点，随后仍能在原地选择另一席', async () => {
    const initial = succeededJob(QUERY)
    const branch = initial.result.viewpoints[1]!
    const firstChild = branch.subViewpoints[0]!
    const secondChild = { ...firstChild, id: 'second-sub', label: '行业机会' }
    api.createAnalysisJob.mockResolvedValue({
      ...initial,
      result: {
        ...initial.result,
        viewpoints: initial.result.viewpoints.map((item) =>
          item.id === branch.id ? { ...item, subViewpoints: [firstChild, secondChild] } : item,
        ),
      },
    })
    const room = '/topic/' + encodeURIComponent(QUERY)
    const router = renderAt(room)
    await screen.findByRole('heading', { name: '本桌观点总览' })
    fireEvent.click(screen.getByRole('link', { name: /^行业机会，/ }))
    expect(await screen.findByRole('heading', { name: '行业机会' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room + '/v2')
    expect(router.state.location.search).toBe('?seat=second-sub')
    const location = router.state.location
    fireEvent.click(screen.getByRole('button', { name: '选择观点：实践反馈' }))
    expect(await screen.findByRole('heading', { name: '实践反馈' })).toBeTruthy()
    expect(router.state.location).toBe(location)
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

      fireEvent.click(screen.getByRole('button', { name: '讨论罗盘' }))
      expect(await screen.findByRole('complementary', { name: '观点导航' })).toBeTruthy()
      expect(screen.queryByRole('complementary', { name: '观点档案' })).toBeNull()
    } finally {
      window.matchMedia = original
    }
  })

  it('左栏能在观点与看山对话之间切换，追问走后端并留下引用', async () => {
    window.sessionStorage.clear()
    renderAt(`/topic/${encodeURIComponent(QUERY)}`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    fireEvent.click(screen.getByRole('button', { name: '选择观点：先工作' }))
    fireEvent.click(screen.getByRole('tab', { name: '看山对话' }))
    const input = await screen.findByLabelText('写下追问')
    fireEvent.change(input, { target: { value: '依据是什么？' } })
    fireEvent.click(screen.getByRole('button', { name: '发送' }))

    expect(await screen.findByText('依据是什么？')).toBeTruthy()
    // 回复来自后端接口，引用编号渲染成可点开的原文链接
    expect(await screen.findByText(/先工作能更早确认方向/)).toBeTruthy()
    expect(await screen.findByRole('link', { name: /\[s1\]/ })).toBeTruthy()
    expect(api.askKanshan).toHaveBeenCalledTimes(1)
    expect(window.sessionStorage.getItem(`kanshan-chat:${QUERY}`)).toContain('依据是什么')

    fireEvent.click(screen.getByRole('tab', { name: '查看观点' }))
    expect(screen.queryByLabelText('写下追问')).toBeNull()
  })

  it('罗盘中心点一下回到议题全景（第 1 层）', async () => {
    const router = renderAt(`/topic/${encodeURIComponent(QUERY)}/v1`)
    await screen.findByRole('heading', { level: 1, name: QUERY })

    const center = await screen.findByRole('link', { name: /回到议题全景/ })
    expect(decodeURIComponent(center.getAttribute('data-href') ?? '')).toBe(`/topic/${QUERY}`)

    fireEvent.click(center)
    expect(await screen.findByRole('heading', { name: '本桌观点总览' })).toBeTruthy()
    expect(decodeURIComponent(router.state.location.pathname)).toBe(`/topic/${QUERY}`)
  })

  it('未匹配路径走 404 错误页', async () => {
    renderAt('/definitely-not-a-route')

    expect(await screen.findByRole('heading', { level: 1, name: '页面未找到' })).toBeTruthy()
  })
})
