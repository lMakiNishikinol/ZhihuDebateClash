import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import type { QuestionRecommendationResponse } from '@/api/roundtable/types'
import { useTopicStore } from './useTopicStore'

const api = vi.hoisted(() => ({
  getQuestionRecommendations: vi.fn(),
  createAnalysisJob: vi.fn(),
  getAnalysisJob: vi.fn(),
}))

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

/** 手动控制何时返回的 Promise，用来模拟「请求还在路上」 */
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolveFn) => {
    resolve = resolveFn
  })
  return { promise, resolve }
}

beforeEach(() => {
  useTopicStore.getState().reset()
  api.getQuestionRecommendations.mockReset()
  api.createAnalysisJob.mockReset()
  api.getAnalysisJob.mockReset()
})

afterEach(() => {
  useTopicStore.getState().reset()
})

describe('useTopicStore 推荐问题', () => {
  it('进行中的请求只发一次，StrictMode 的重复调用复用同一次结果', async () => {
    const pending = deferred<QuestionRecommendationResponse>()
    api.getQuestionRecommendations.mockReturnValue(pending.promise)

    const first = useTopicStore.getState().loadRecommendations(6)
    const second = useTopicStore.getState().loadRecommendations(6)

    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(1)
    expect(useTopicStore.getState().isLoadingRecommendations).toBe(true)

    pending.resolve(recommendations(['议题甲']))
    await Promise.all([first, second])

    expect(useTopicStore.getState().recommendations?.items[0]?.title).toBe('议题甲')
    expect(useTopicStore.getState().isLoadingRecommendations).toBe(false)
  })

  it('请求结束后再次调用会重新抽题', async () => {
    api.getQuestionRecommendations
      .mockResolvedValueOnce(recommendations(['第一轮']))
      .mockResolvedValueOnce(recommendations(['第二轮']))

    await useTopicStore.getState().loadRecommendations(6)
    await useTopicStore.getState().loadRecommendations(6)

    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(2)
    expect(useTopicStore.getState().recommendations?.items[0]?.title).toBe('第二轮')
  })

  it('请求进行中不清空旧推荐，成功后整批替换', async () => {
    useTopicStore.setState({ recommendations: recommendations(['旧推荐']) })
    const pending = deferred<QuestionRecommendationResponse>()
    api.getQuestionRecommendations.mockReturnValue(pending.promise)

    const request = useTopicStore.getState().loadRecommendations(6)

    // 请求还在路上：旧列表原样保留，页面不会闪空
    expect(useTopicStore.getState().recommendations?.items[0]?.title).toBe('旧推荐')

    pending.resolve(recommendations(['新推荐']))
    await request

    expect(useTopicStore.getState().recommendations?.items[0]?.title).toBe('新推荐')
  })

  it('请求失败时保留旧推荐，并记录错误供页面兜底', async () => {
    const old = recommendations(['旧推荐'])
    useTopicStore.setState({ recommendations: old })
    api.getQuestionRecommendations.mockRejectedValue(new ApiError('NETWORK_ERROR', '离线'))

    await useTopicStore.getState().loadRecommendations(6)

    const state = useTopicStore.getState()
    expect(state.recommendations?.items[0]?.title).toBe('旧推荐')
    expect(state.recommendationsError).toBeInstanceOf(ApiError)
    expect(state.isLoadingRecommendations).toBe(false)
  })
})
