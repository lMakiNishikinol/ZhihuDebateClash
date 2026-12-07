import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import type { QuestionRecommendationResponse } from '@/api/roundtable/types'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { LobbyPage } from './LobbyPage'

const api = vi.hoisted(() => ({
  getQuestionRecommendations: vi.fn(),
  createAnalysisJob: vi.fn(),
  getAnalysisJob: vi.fn(),
}))

// Canvas 粒子在真实浏览器里验证，jsdom 里只留空节点
vi.mock('@/components/ParticleBackground/ParticleBackground', () => ({ default: () => null }))
vi.mock('@/api/roundtable/roundtableApi', () => ({
  getQuestionRecommendations: api.getQuestionRecommendations,
  createAnalysisJob: api.createAnalysisJob,
  getAnalysisJob: api.getAnalysisJob,
}))

function recommendations(titles: string[]): QuestionRecommendationResponse {
  return {
    mode: 'static',
    personalized: false,
    oauthAvailable: false,
    items: titles.map((title) => ({ title, source: 'static' as const, reason: '示例议题' })),
    generatedAt: '2026-12-04T10:00:00.000Z',
  }
}

/** 手动控制何时返回的 Promise，用来观察「请求进行中」的页面状态 */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolveFn) => {
    resolve = resolveFn
  })
  return { promise, resolve }
}

function mount(strict = false) {
  const page = (
    <MemoryRouter>
      <LobbyPage />
    </MemoryRouter>
  )
  return render(strict ? <StrictMode>{page}</StrictMode> : page)
}

beforeEach(() => {
  useTopicStore.getState().reset()
  api.getQuestionRecommendations.mockReset()
  api.createAnalysisJob.mockReset()
  api.getAnalysisJob.mockReset()
})

afterEach(() => {
  cleanup()
})

describe('大厅推荐议题', () => {
  it('进入大厅请求一次推荐，并把议题排成长廊里的桌子', async () => {
    api.getQuestionRecommendations.mockResolvedValue(recommendations(['议题甲']))

    mount()

    expect(await screen.findByRole('link', { name: '进入圆桌：议题甲' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(1)
    expect(api.getQuestionRecommendations).toHaveBeenCalledWith(6)
  })

  it('StrictMode 的同一次挂载只发一次请求', async () => {
    api.getQuestionRecommendations.mockResolvedValue(recommendations(['议题甲']))

    mount(true)

    expect(await screen.findByRole('link', { name: '进入圆桌：议题甲' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(1)
  })

  it('离开再进入会重新抽题，请求中保留旧列表，成功后平滑替换', async () => {
    api.getQuestionRecommendations.mockResolvedValueOnce(recommendations(['旧议题']))
    const view = mount()
    await screen.findByRole('link', { name: '进入圆桌：旧议题' })
    view.unmount()

    const pending = deferred<QuestionRecommendationResponse>()
    api.getQuestionRecommendations.mockReturnValueOnce(pending.promise)
    mount()

    // 重新进入是新的挂载，旧推荐在，但必须再请求一次
    expect(screen.getByRole('link', { name: '进入圆桌：旧议题' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(2)
    // 请求进行中不出现骨架屏，列表不闪空
    expect(screen.queryByText('正在加载议题…')).toBeNull()

    await act(async () => {
      pending.resolve(recommendations(['新议题']))
    })

    expect(await screen.findByRole('link', { name: '进入圆桌：新议题' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '进入圆桌：旧议题' })).toBeNull()
  })

  it('重新进入时请求失败，旧推荐仍保留，并给出错误兜底', async () => {
    api.getQuestionRecommendations.mockResolvedValueOnce(recommendations(['旧议题']))
    const view = mount()
    await screen.findByRole('link', { name: '进入圆桌：旧议题' })
    view.unmount()

    api.getQuestionRecommendations.mockRejectedValueOnce(new ApiError('NETWORK_ERROR', '离线'))
    mount()

    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.getByRole('link', { name: '进入圆桌：旧议题' })).toBeTruthy()
  })
})
