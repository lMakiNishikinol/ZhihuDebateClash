import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { RouterProvider, createMemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/errors'
import type { QuestionRecommendationResponse } from '@/api/roundtable/types'
import { ThemeProvider } from '@/hooks/useTheme'
import { MainLayout } from '@/layouts/MainLayout/MainLayout'
import { ErrorPage } from '@/pages/ErrorPage/ErrorPage'
import { useAuthStore } from '@/stores/auth/useAuthStore'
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

/** 还在跑的任务：房间页会进入加载态并开始轮询 */
function runningJob(query: string, jobId = 'job_running') {
  return {
    jobId,
    status: 'running' as const,
    query,
    retrievalBudget: 30,
    progress: { stage: 'searching' as const, collectedSources: 1, targetSources: 30 },
    createdAt: '2026-12-04T10:00:00.000Z',
    updatedAt: '2026-12-04T10:00:05.000Z',
  }
}

/** 跨页记录用的 sessionStorage 键，与 @/lib/analysisJobStorage 保持一致 */
const JOB_KEY = 'roundtable:analysis-job'

const QUERY = '大学毕业后应该考研还是工作？'
const ZHIHU_SESSION = {
  user: { uid: 'test-user', fullname: '知乎用户' },
  expiresAt: 1_800_000_000_000,
}

function hotRecommendations(
  title: string,
  fallbackReason = 'not_logged_in',
): QuestionRecommendationResponse {
  return {
    mode: 'hot',
    personalized: false,
    oauthAvailable: true,
    fallbackReason,
    items: [{ title, source: 'zhihu_hot', reason: '来自知乎热榜' }],
    generatedAt: '2026-12-04T10:00:00.000Z',
  }
}

beforeEach(() => {
  useTopicStore.getState().reset()
  useAuthStore.setState(useAuthStore.getInitialState())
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

describe('知乎登录与推荐', () => {
  it('探测匿名会话并提供浏览器授权链接，授权失败回跳仍显示推荐', async () => {
    api.getZhihuSession.mockRejectedValue(new ApiError('NETWORK_ERROR', '离线'))
    api.getQuestionRecommendations.mockResolvedValue(hotRecommendations('匿名热榜'))

    renderAt('/?oauth=error')

    const login = await screen.findByRole('link', { name: '登录知乎' })
    expect(login.getAttribute('href')).toBe('/api/auth/zhihu/start')
    expect(api.getZhihuSession).toHaveBeenCalledTimes(1)
    expect(screen.getByText('知乎授权未完成，可以继续浏览推荐议题。')).toBeTruthy()
    expect(screen.getByRole('link', { name: '进入圆桌：匿名热榜' })).toBeTruthy()
  })

  it('授权回跳恢复会话，重新请求收藏推荐，退出后刷新匿名热榜', async () => {
    api.getZhihuSession.mockResolvedValue(ZHIHU_SESSION)
    api.getQuestionRecommendations
      .mockResolvedValueOnce(hotRecommendations('初次热榜'))
      .mockResolvedValueOnce({
        ...hotRecommendations('收藏推荐'),
        mode: 'personalized',
        personalized: true,
        fallbackReason: undefined,
      })
      .mockResolvedValueOnce(hotRecommendations('退出后热榜'))

    renderAt('/?oauth=success')

    expect(await screen.findByText('知乎用户')).toBeTruthy()
    expect(await screen.findByText('按近期收藏排序')).toBeTruthy()
    expect(screen.getByRole('link', { name: '进入圆桌：收藏推荐' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '退出知乎登录' }))

    expect(await screen.findByRole('link', { name: '进入圆桌：退出后热榜' })).toBeTruthy()
    expect(screen.getByRole('link', { name: '登录知乎' })).toBeTruthy()
    expect(screen.queryByText('知乎用户')).toBeNull()
    expect(screen.queryByRole('link', { name: '进入圆桌：收藏推荐' })).toBeNull()
    expect(api.logoutZhihuUser).toHaveBeenCalledTimes(1)
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(3)
  })

  it('已登录且无近期收藏时保留会话和热榜，并说明兜底原因', async () => {
    api.getZhihuSession.mockResolvedValue(ZHIHU_SESSION)
    api.getQuestionRecommendations.mockResolvedValue(
      hotRecommendations('无收藏热榜', 'no_recent_favorites'),
    )

    renderAt('/')

    expect(await screen.findByText('知乎用户')).toBeTruthy()
    expect(await screen.findByText('暂无近期收藏，展示知乎热榜')).toBeTruthy()
    expect(screen.getByRole('link', { name: '进入圆桌：无收藏热榜' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '登录知乎' })).toBeNull()
  })

  it('退出后忽略较晚返回的收藏推荐', async () => {
    let resolvePersonalized!: (data: QuestionRecommendationResponse) => void
    const personalized = new Promise<QuestionRecommendationResponse>((resolve) => {
      resolvePersonalized = resolve
    })
    api.getZhihuSession.mockResolvedValue(ZHIHU_SESSION)
    api.getQuestionRecommendations
      .mockResolvedValueOnce(hotRecommendations('初次热榜'))
      .mockReturnValueOnce(personalized)
      .mockResolvedValueOnce(hotRecommendations('匿名热榜'))

    renderAt('/')
    const logout = await screen.findByRole('button', { name: '退出知乎登录' })
    await waitFor(() => expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(2))
    fireEvent.click(logout)
    await screen.findByRole('link', { name: '进入圆桌：匿名热榜' })

    await act(async () => {
      resolvePersonalized({
        ...hotRecommendations('旧收藏推荐'),
        mode: 'personalized',
        personalized: true,
      })
    })
    expect(screen.queryByText('旧收藏推荐')).toBeNull()
    expect(screen.getByRole('link', { name: '进入圆桌：匿名热榜' })).toBeTruthy()
  })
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

  it('树节点按层级跳转，右栏档案卡仍在原地只选观点', async () => {
    const room = '/topic/' + encodeURIComponent(QUERY)
    const router = renderAt(room)
    await screen.findByRole('heading', { name: '本桌观点总览' })
    // 观点列表现在只在「子观点树」里，罗盘页换成相关贴子
    fireEvent.click(screen.getByRole('button', { name: '子观点树' }))
    fireEvent.click(screen.getByRole('button', { name: '查看档案：视情况' }))
    expect(await screen.findByRole('heading', { name: '视情况' })).toBeTruthy()
    // 右栏档案卡是「看档案」，不换层
    expect(router.state.location.pathname).toBe(room)
    // 树节点是真链接：点另一个主观点直接进那一层（issue #12）
    fireEvent.click(await screen.findByRole('link', { name: /^先工作\s*1$/ }))
    expect(await screen.findByRole('heading', { name: '先工作 · 子观点总览' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room + '/v2')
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

describe('分析任务跨页恢复', () => {
  const room = '/topic/' + encodeURIComponent(QUERY)

  it('切到大厅再回到房间时按 jobId 恢复，不再创建新任务', async () => {
    api.createAnalysisJob.mockResolvedValue(runningJob(QUERY))
    api.getAnalysisJob.mockResolvedValue(succeededJob(QUERY))

    const router = renderAt(room)
    // 创建成功那一刻才会写下 jobId 与跨页记录
    await waitFor(() => expect(useTopicStore.getState().jobId).toBe('job_running'))
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('link', { name: '← 大厅' }))
    expect(await screen.findByRole('heading', { level: 1, name: '走进观点的大厅' })).toBeTruthy()

    fireEvent.click(await screen.findByRole('link', { name: `进入圆桌：${QUERY}` }))
    // 回来后直接拿恢复到的结果，而不是重新分析一遍
    expect(await screen.findByRole('heading', { name: '本桌观点总览' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(room)
    expect(api.getAnalysisJob).toHaveBeenCalledWith('job_running', expect.anything())
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
  })

  it('刷新后按 sessionStorage 的记录恢复，不调用创建接口', async () => {
    window.sessionStorage.setItem(JOB_KEY, JSON.stringify({ jobId: 'job_restored', query: QUERY }))
    api.getAnalysisJob.mockResolvedValue(succeededJob(QUERY))

    renderAt(room)

    expect(await screen.findByRole('heading', { name: '本桌观点总览' })).toBeTruthy()
    expect(api.getAnalysisJob).toHaveBeenCalledWith('job_restored', expect.anything())
    expect(api.createAnalysisJob).not.toHaveBeenCalled()
  })

  it('恢复的任务还在跑时继续轮询到结束', async () => {
    window.sessionStorage.setItem(JOB_KEY, JSON.stringify({ jobId: 'job_resumed', query: QUERY }))
    api.getAnalysisJob
      .mockResolvedValueOnce(runningJob(QUERY, 'job_resumed'))
      .mockResolvedValueOnce(succeededJob(QUERY))

    renderAt(room)

    // 第一次 GET 恢复出「还在跑」，轮询间隔 1.8s 后再取一次终态
    expect(
      await screen.findByRole('heading', { name: '本桌观点总览' }, { timeout: 4000 }),
    ).toBeTruthy()
    expect(api.getAnalysisJob).toHaveBeenCalledTimes(2)
    expect(api.getAnalysisJob).toHaveBeenNthCalledWith(2, 'job_resumed', expect.anything())
    expect(api.createAnalysisJob).not.toHaveBeenCalled()
  })

  it('恢复的任务已失败时恢复错误态', async () => {
    window.sessionStorage.setItem(JOB_KEY, JSON.stringify({ jobId: 'job_failed', query: QUERY }))
    api.getAnalysisJob.mockResolvedValue({
      ...runningJob(QUERY, 'job_failed'),
      status: 'failed' as const,
      error: { code: 'NO_ZHIHU_RESULTS', message: '没有找到相关讨论。' },
    })

    renderAt(room)

    expect(await screen.findByText('没有找到相关讨论')).toBeTruthy()
    expect(api.createAnalysisJob).not.toHaveBeenCalled()
  })

  it('恢复的任务已过期时清掉记录并提示重新提交', async () => {
    window.sessionStorage.setItem(JOB_KEY, JSON.stringify({ jobId: 'job_expired', query: QUERY }))
    api.getAnalysisJob.mockRejectedValue(
      new ApiError('ANALYSIS_JOB_NOT_FOUND', '分析任务不存在', { status: 404 }),
    )

    renderAt(room)

    expect(await screen.findByText('任务已过期')).toBeTruthy()
    expect(screen.getByRole('button', { name: '重新提交' })).toBeTruthy()
    expect(window.sessionStorage.getItem(JOB_KEY)).toBeNull()
    // 过期只清记录，这一次进入房间不能顺手再 POST 一个新任务
    expect(api.createAnalysisJob).not.toHaveBeenCalled()
  })

  it('别的议题的记录不会被当成本议题的任务', async () => {
    window.sessionStorage.setItem(
      JOB_KEY,
      JSON.stringify({ jobId: 'job_other', query: '另一个议题' }),
    )

    renderAt(room)

    expect(await screen.findByRole('heading', { name: '本桌观点总览' })).toBeTruthy()
    expect(api.getAnalysisJob).not.toHaveBeenCalled()
    expect(api.createAnalysisJob).toHaveBeenCalledTimes(1)
    expect(api.createAnalysisJob).toHaveBeenCalledWith({ query: QUERY }, expect.anything())
    // 新任务覆盖旧记录，之后回来恢复的是本议题
    expect(JSON.parse(window.sessionStorage.getItem(JOB_KEY) ?? 'null')).toEqual({
      jobId: 'job_test',
      query: QUERY,
    })
  })

  it('用户主动取消后清掉记录，不会恢复旧任务', async () => {
    api.createAnalysisJob.mockResolvedValue(runningJob(QUERY))

    renderAt(room)
    await waitFor(() => expect(useTopicStore.getState().jobId).toBe('job_running'))
    // 任务还在跑的时候，记录已经落在 sessionStorage 里
    expect(JSON.parse(window.sessionStorage.getItem(JOB_KEY) ?? 'null')).toEqual({
      jobId: 'job_running',
      query: QUERY,
    })

    fireEvent.click(screen.getByRole('link', { name: '取消并返回提问' }))

    // 取消是用户明确放弃：跨页记录随之清空
    await waitFor(() => expect(window.sessionStorage.getItem(JOB_KEY)).toBeNull())
    expect(useTopicStore.getState().jobId).toBeUndefined()
  })
})
