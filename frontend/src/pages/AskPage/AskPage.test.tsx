import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/api/errors'
import type { QuestionRecommendationResponse } from '@/api/roundtable/types'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { AskPage } from './AskPage'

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
    <MemoryRouter initialEntries={['/ask']}>
      <AskPage />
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

describe('提问页候选议题', () => {
  it('进入提问页请求一次推荐，并渲染候选议题', async () => {
    api.getQuestionRecommendations.mockResolvedValue(recommendations(['候选甲']))

    mount()

    expect(await screen.findByRole('link', { name: '候选甲' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(1)
    expect(api.getQuestionRecommendations).toHaveBeenCalledWith(6)
  })

  it('StrictMode 的同一次挂载只发一次请求', async () => {
    api.getQuestionRecommendations.mockResolvedValue(recommendations(['候选甲']))

    mount(true)

    expect(await screen.findByRole('link', { name: '候选甲' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(1)
  })

  it('离开再进入会重新抽题，请求中保留旧候选，成功后替换', async () => {
    api.getQuestionRecommendations.mockResolvedValueOnce(recommendations(['旧候选']))
    const view = mount()
    await screen.findByRole('link', { name: '旧候选' })
    view.unmount()

    const pending = deferred<QuestionRecommendationResponse>()
    api.getQuestionRecommendations.mockReturnValueOnce(pending.promise)
    mount()

    expect(screen.getByRole('link', { name: '旧候选' })).toBeTruthy()
    expect(api.getQuestionRecommendations).toHaveBeenCalledTimes(2)

    await act(async () => {
      pending.resolve(recommendations(['新候选']))
    })

    expect(await screen.findByRole('link', { name: '新候选' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: '旧候选' })).toBeNull()
  })

  it('重新进入时请求失败，旧候选仍保留', async () => {
    api.getQuestionRecommendations.mockResolvedValueOnce(recommendations(['旧候选']))
    const view = mount()
    await screen.findByRole('link', { name: '旧候选' })
    view.unmount()

    api.getQuestionRecommendations.mockRejectedValueOnce(new ApiError('NETWORK_ERROR', '离线'))
    mount()

    expect(screen.getByRole('link', { name: '旧候选' })).toBeTruthy()
  })
})
