import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { RoomPage } from './RoomPage'
import { apiClient } from '@/api/apiClient'
import { ApiError } from '@/api/errors'
import { mockAnalysis } from '@/testing/fixtures/roundtableFixtures'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Saved historical response replay, NOT a fresh live API verification.
const saved = JSON.parse(
  readFileSync(resolve('../docs/acceptance/issue4-related-posts-live/evidence.json'), 'utf8'),
).related.body
let mode: 'loading' | 'error' | 'overview' = 'loading'
let compact = false
vi.mock('@/api/apiClient', () => ({ apiClient: { get: vi.fn() } }))
vi.mock('@/hooks/useRoomAnalysis', () => ({
  useRoomAnalysis: () => ({
    mode,
    depth: 1,
    focus: undefined,
    progressView: undefined,
    errorCopy: { title: '分析失败', action: 'edit' },
    submitQuery: vi.fn(),
    cancel: vi.fn(),
  }),
}))
vi.mock('@/components/StageScene/StageScene', () => ({ StageScene: () => <div>测试舞台</div> }))
const get = vi.mocked(apiClient.get)
function mount() {
  return render(
    <MemoryRouter initialEntries={['/topic/' + encodeURIComponent(saved.query)]}>
      <RoomPage />
    </MemoryRouter>,
  )
}
beforeEach(() => {
  mode = 'loading'
  compact = false
  get.mockReset().mockResolvedValue({ data: saved })
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query.includes('max-width') ? compact : false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
  useTopicStore.setState({
    ...useTopicStore.getInitialState(),
    result: { ...mockAnalysis, topic: { query: saved.query } },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  useTopicStore.setState(useTopicStore.getInitialState())
})
describe('RoomPage independent related posts (offline response replay)', () => {
  it.each(['loading', 'error'] as const)(
    'shows three saved real titles/types/links during AI %s',
    async (analysisMode) => {
      mode = analysisMode
      mount()
      const region = await screen.findByRole('region', { name: '相关帖子' })
      await within(region).findByText('实时检索')
      expect(within(region).getAllByRole('link')).toHaveLength(3)
      saved.items.forEach((item: { title: string; url: string; type: string }) => {
        expect(within(region).getByRole('link', { name: item.title }).getAttribute('href')).toBe(
          item.url,
        )
      })
      expect(within(region).getAllByText('知乎文章')).toHaveLength(2)
      expect(within(region).getAllByText('知乎回答')).toHaveLength(1)
      expect(get).toHaveBeenCalledTimes(1)
    },
  )
  it('AI loading → failure → success keeps exactly one GET and one related region', async () => {
    const view = mount()
    await screen.findByText('实时检索')
    for (const next of ['error', 'overview', 'loading'] as const) {
      mode = next
      view.rerender(
        <MemoryRouter>
          <RoomPage />
        </MemoryRouter>,
      )
      expect(screen.getAllByRole('region', { name: '相关帖子' })).toHaveLength(1)
      expect(screen.getByText('实时检索')).toBeDefined()
    }
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('successful analysis preserves compass/tree layout without duplicate related posts', async () => {
    mode = 'overview'
    mount()
    await screen.findByText('实时检索')
    expect(screen.getByRole('group', { name: '全局观点罗盘' })).toBeDefined()
    expect(screen.getAllByRole('region', { name: '相关帖子' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '子观点树' }))
    expect(screen.getByRole('button', { name: '观点罗盘' })).toBeDefined()
    fireEvent.click(screen.getByRole('button', { name: '观点罗盘' }))
    expect(screen.getAllByRole('region', { name: '相关帖子' })).toHaveLength(1)
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('mobile drawer close/reopen and Escape do not refetch', async () => {
    mode = 'error'
    compact = true
    mount()
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('region', { name: '相关帖子' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '相关帖子' }))
    await screen.findByText('实时检索')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: '相关帖子' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '相关帖子' }))
    expect(screen.getAllByRole('region', { name: '相关帖子' })).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '关闭右侧边栏' }))
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('mock, empty and error states stay independent of failed AI', async () => {
    mode = 'error'
    get.mockResolvedValueOnce({
      data: {
        ...saved,
        mode: 'mock',
        items: saved.items.map((item: object, i: number) => ({
          ...item,
          url: 'https://example.invalid/' + i,
        })),
      },
    })
    const view = mount()
    await screen.findByText('演示数据')
    expect(
      within(screen.getByRole('region', { name: '相关帖子' })).queryAllByRole('link'),
    ).toHaveLength(0)
    view.unmount()
    get.mockResolvedValueOnce({ data: { ...saved, items: [] } })
    const empty = mount()
    await act(async () => {})
    expect(screen.getByRole('region', { name: '相关帖子' }).textContent).toBe('')
    expect(screen.getByTestId('room-ornament')).toBeDefined()
    empty.unmount()
    get.mockRejectedValueOnce(new ApiError('ZHIHU_RATE_LIMITED', 'rate limited', { status: 429 }))
    mount()
    await screen.findByText(/知乎请求过于频繁/)
    expect(screen.getByRole('button', { name: '重试相关帖子' })).toBeDefined()
  })
})
