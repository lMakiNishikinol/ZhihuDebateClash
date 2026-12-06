import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { AxiosResponse } from 'axios'
import { apiClient } from '@/api/apiClient'
import { ApiError, toApiError } from '@/api/errors'
import { useRelatedPosts } from './useRelatedPosts'

vi.mock('@/api/apiClient', () => ({ apiClient: { get: vi.fn() } }))
const get = vi.mocked(apiClient.get)
const payload = (
  query = 'AI',
  mode = 'live',
  items: unknown[] = [1, 2, 3].map((id) => ({
    id: String(id),
    type: 'answer',
    title: `帖子 ${id}`,
    url:
      mode === 'mock'
        ? `https://example.invalid/${id}`
        : `https://www.zhihu.com/question/10/answer/${id}`,
  })),
) => ({ query, mode, items, generatedAt: '2026-12-06T00:00:00.000Z' })
const response = (data: unknown) => ({ data }) as AxiosResponse
function deferred() {
  let resolve!: (value: AxiosResponse) => void
  const promise = new Promise<AxiosResponse>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})

describe('useRelatedPosts', () => {
  it('validates live response and requests limit 3 through apiClient', async () => {
    get.mockResolvedValue(response(payload()))
    const { result } = renderHook(() => useRelatedPosts(' AI '))
    expect(result.current.status).toBe('loading')
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.posts).toHaveLength(3)
    expect(result.current.mode).toBe('live')
    expect(result.current.query).toBe('AI')
    expect(result.current.generatedAt).toBe('2026-12-06T00:00:00.000Z')
    expect(get).toHaveBeenCalledWith('/topics/related-posts', {
      params: { query: 'AI', limit: 3 },
      signal: expect.any(AbortSignal),
    })
  })
  it.each(['live', 'mock', 'fallback'])(
    'keeps %s mode even for an empty successful result',
    async (mode) => {
      get.mockResolvedValue(response(payload('AI', mode, [])))
      const { result } = renderHook(() => useRelatedPosts('AI'))
      await waitFor(() => expect(result.current.status).toBe('empty'))
      expect(result.current.posts).toEqual([])
      expect(result.current.mode).toBe(mode)
    },
  )
  it('keeps mock posts as mock and caps excess results at three', async () => {
    const data = payload('AI', 'mock')
    data.items.push({ id: '4', type: 'article', title: '第四条', url: 'https://example.invalid/4' })
    get.mockResolvedValue(response(data))
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(result.current.mode).toBe('mock')
    expect(result.current.posts).toHaveLength(3)
  })
  it.each([
    ['INVALID_REQUEST', 400],
    ['ZHIHU_AUTH_FAILED', 401],
    ['ZHIHU_RATE_LIMITED', 429],
    ['INTERNAL_ERROR', 500],
    ['ZHIHU_UPSTREAM_ERROR', 502],
    ['NO_ZHIHU_RESULTS', 404],
  ] as const)('%s never disables future topic requests', async (code, status) => {
    get
      .mockRejectedValueOnce(new ApiError(code, 'not rendered', { status }))
      .mockResolvedValueOnce(response(payload('new')))
    const { result, rerender } = renderHook(({ query }) => useRelatedPosts(query), {
      initialProps: { query: 'AI' },
    })
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.errorCode).toBe(code)
    rerender({ query: 'new' })
    expect(result.current.posts).toEqual([])
    await waitFor(() => expect(result.current.status).toBe('ready'))
    expect(get).toHaveBeenCalledTimes(2)
  })
  it('only ENDPOINT_NOT_FOUND is unsupported; errors.ts distinguishes a bare 404 from business 404', async () => {
    const bare = toApiError({ isAxiosError: true, response: { status: 404, data: '' } })
    const business = toApiError({
      isAxiosError: true,
      response: { status: 404, data: { error: { code: 'NO_ZHIHU_RESULTS' } } },
    })
    expect(bare.code).toBe('ENDPOINT_NOT_FOUND')
    expect(business.code).toBe('NO_ZHIHU_RESULTS')
    get.mockRejectedValue(bare)
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await waitFor(() => expect(result.current.status).toBe('unsupported'))
    expect(result.current.retryable).toBe(false)
  })
  it.each(['NETWORK_ERROR', 'REQUEST_TIMEOUT'])(
    '%s retries automatically only once with backoff',
    async (code) => {
      vi.useFakeTimers()
      get.mockRejectedValue(new ApiError(code, 'failed'))
      const { result } = renderHook(() => useRelatedPosts('AI'))
      await act(async () => {})
      expect(get).toHaveBeenCalledTimes(1)
      expect(result.current.status).toBe('loading')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(600)
      })
      expect(get).toHaveBeenCalledTimes(2)
      expect(result.current.status).toBe('error')
      expect(result.current.retryable).toBe(true)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60000)
      })
      expect(get).toHaveBeenCalledTimes(2)
    },
  )
  it('network auto retry can recover successfully', async () => {
    vi.useFakeTimers()
    get
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'failed'))
      .mockResolvedValueOnce(response(payload()))
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await act(async () => {})
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600)
    })
    expect(result.current.status).toBe('ready')
  })
  it('403 is error rather than unsupported and never retries automatically', async () => {
    vi.useFakeTimers()
    get.mockRejectedValue(new ApiError('ZHIHU_UPSTREAM_ERROR', 'denied', { status: 403 }))
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await act(async () => {})
    expect(result.current.status).toBe('error')
    expect(result.current.errorStatus).toBe(403)
    expect(result.current.retryable).toBe(false)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
      result.current.retry()
    })
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('429 never retries automatically but manual retry can submit the same query', async () => {
    vi.useFakeTimers()
    get
      .mockRejectedValueOnce(new ApiError('ZHIHU_RATE_LIMITED', 'failed', { status: 429 }))
      .mockResolvedValueOnce(response(payload()))
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await act(async () => {})
    expect(result.current.status).toBe('error')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(get).toHaveBeenCalledTimes(1)
    await act(async () => {
      result.current.retry()
    })
    expect(get).toHaveBeenCalledTimes(2)
    expect(result.current.status).toBe('ready')
  })
  it('cancels requests on unmount and ignores a response even if transport ignores abort', async () => {
    const pending = deferred()
    get.mockReturnValue(pending.promise)
    const { result, unmount } = renderHook(() => useRelatedPosts('AI'))
    const signal = get.mock.calls[0][1]?.signal
    const before = result.current
    unmount()
    expect(signal?.aborted).toBe(true)
    await act(async () => {
      pending.resolve(response(payload()))
    })
    expect(result.current).toBe(before)
  })
  it('switching query clears posts immediately and an old response cannot overwrite the new result', async () => {
    const old = deferred()
    get.mockReturnValueOnce(old.promise).mockResolvedValueOnce(response(payload('new')))
    const { result, rerender } = renderHook(({ query }) => useRelatedPosts(query), {
      initialProps: { query: 'old' },
    })
    const signal = get.mock.calls[0][1]?.signal
    rerender({ query: 'new' })
    expect(signal?.aborted).toBe(true)
    expect(result.current.posts).toEqual([])
    await waitFor(() => expect(result.current.status).toBe('ready'))
    await act(async () => {
      old.resolve(response(payload('old')))
    })
    expect(result.current.query).toBe('new')
  })
  it('ready A → B → A never flashes a cached old A snapshot', async () => {
    get.mockResolvedValueOnce(response(payload('A'))).mockReturnValue(new Promise(() => {}))
    const { result, rerender } = renderHook(({ query }) => useRelatedPosts(query), {
      initialProps: { query: 'A' },
    })
    await waitFor(() => expect(result.current.status).toBe('ready'))
    rerender({ query: 'B' })
    expect(result.current.posts).toEqual([])
    rerender({ query: 'A' })
    expect(result.current.status).toBe('loading')
    expect(result.current.posts).toEqual([])
  })
  it('switching or unmounting during retry backoff clears the pending timer', async () => {
    vi.useFakeTimers()
    get
      .mockRejectedValueOnce(new ApiError('NETWORK_ERROR', 'failed'))
      .mockResolvedValueOnce(response(payload('new')))
    const { result, rerender, unmount } = renderHook(({ query }) => useRelatedPosts(query), {
      initialProps: { query: 'old' },
    })
    await act(async () => {})
    await act(async () => {
      rerender({ query: 'new' })
    })
    expect(result.current.status).toBe('ready')
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(get).toHaveBeenCalledTimes(2)
    unmount()
    get.mockReset().mockRejectedValue(new ApiError('REQUEST_TIMEOUT', 'failed'))
    const next = renderHook(() => useRelatedPosts('AI'))
    await act(async () => {})
    next.unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60000)
    })
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('empty input stays idle and creates no request', () => {
    const { result } = renderHook(() => useRelatedPosts('  '))
    expect(result.current.status).toBe('idle')
    expect(get).not.toHaveBeenCalled()
  })
  it.each([
    { mode: 'other' },
    { query: 'wrong' },
    { generatedAt: 'invalid' },
    { items: {} },
    {
      items: [
        { id: '', type: 'answer', title: 'x', url: 'https://www.zhihu.com/question/1/answer/1' },
      ],
    },
    {
      items: [
        { id: 'x', type: 'video', title: 'x', url: 'https://www.zhihu.com/question/1/answer/1' },
      ],
    },
    {
      items: [
        { id: 'x', type: 'answer', title: '', url: 'https://www.zhihu.com/question/1/answer/1' },
      ],
    },
    { items: [{ id: 'x', type: 'answer', title: 'x', url: 'javascript:alert(1)' }] },
    {
      items: [
        {
          id: 'x',
          type: 'answer',
          title: 'x',
          url: 'https://www.zhihu.com.evil.test/question/1/answer/1',
        },
      ],
    },
    {
      items: [
        { id: 'x', type: 'answer', title: 'x', url: 'http://www.zhihu.com/question/1/answer/1' },
      ],
    },
  ])('malformed response is an error rather than an empty result: %j', async (patch) => {
    get.mockResolvedValue(response({ ...payload(), ...patch }))
    const { result } = renderHook(() => useRelatedPosts('AI'))
    await waitFor(() => expect(result.current.status).toBe('error'))
    expect(result.current.errorCode).toBe('MALFORMED_RESPONSE')
    expect(result.current.posts).toEqual([])
  })
})
