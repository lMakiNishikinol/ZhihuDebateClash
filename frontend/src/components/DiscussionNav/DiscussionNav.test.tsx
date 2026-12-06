import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { DiscussionNav } from './DiscussionNav'
import type { RelatedPostsResult } from '@/hooks/useRelatedPosts'

const posts = [1, 2, 3].map((id) => ({
  id: String(id),
  type: 'answer' as const,
  title: `帖子 ${id}`,
  href: `https://www.zhihu.com/question/10/answer/${id}`,
  meta: '知乎回答',
}))
const state = (patch: Partial<RelatedPostsResult> = {}): RelatedPostsResult => ({
  status: 'ready',
  posts,
  mode: 'live',
  query: 'AI',
  generatedAt: '2026-12-06T00:00:00.000Z',
  retryable: false,
  retry: vi.fn(),
  ...patch,
})
function mount(related: RelatedPostsResult) {
  render(
    <MemoryRouter>
      <DiscussionNav
        related={related}
        root={{ id: 'root', label: 'AI', evidence: 'strong', children: [] }}
        basePath="/topic/AI"
        selectedId={null}
        onSelect={vi.fn()}
        onNavigate={vi.fn()}
        onClose={vi.fn()}
      />
    </MemoryRouter>,
  )
  return within(screen.getByRole('region', { name: '相关帖子' }))
}
afterEach(cleanup)
describe('DiscussionNav related posts', () => {
  it('live cards have real external links, types, icons and retrieval time', () => {
    const region = mount(state())
    expect(region.getByText('实时检索').title).toContain('检索时间')
    const links = region.getAllByRole('link')
    expect(links).toHaveLength(3)
    expect(links[0].getAttribute('target')).toBe('_blank')
    expect(links[0].getAttribute('rel')).toContain('noopener')
    expect(links[0].getAttribute('href')).toContain('https://www.zhihu.com/')
    expect(region.getAllByText('知乎回答')).toHaveLength(3)
    expect(region.getAllByText('↗')).toHaveLength(3)
  })
  it('mock posts are visibly marked and never link to example.invalid', () => {
    const region = mount(
      state({
        mode: 'mock',
        posts: posts.map((p) => ({ ...p, href: 'https://example.invalid/' + p.id })),
      }),
    )
    expect(region.getByText('演示数据')).toBeDefined()
    expect(region.getByText('帖子 1')).toBeDefined()
    expect(region.queryAllByRole('link')).toHaveLength(0)
  })
  it('fallback links work but are labelled as fallback', () => {
    const region = mount(state({ mode: 'fallback' }))
    expect(region.getByText('兜底数据')).toBeDefined()
    expect(region.getAllByRole('link')).toHaveLength(3)
    expect(region.queryByText('实时检索')).toBeNull()
  })
  it.each(['idle', 'loading', 'empty', 'unsupported'] as const)(
    '%s keeps the original ornament without empty-result text',
    (status) => {
      const region = mount(state({ status, posts: [] }))
      expect(region.queryAllByRole('link')).toHaveLength(0)
      expect(region.queryByRole('alert')).toBeNull()
      expect(screen.getByTestId('room-ornament')).toBeDefined()
      expect(screen.getByRole('region', { name: '相关帖子' }).textContent).toBe('')
    },
  )
  it('empty mock response does not pretend to have mock cards', () => {
    const region = mount(state({ mode: 'mock', status: 'empty', posts: [] }))
    expect(region.queryByText('演示数据')).toBeNull()
    expect(screen.getByTestId('room-ornament')).toBeDefined()
  })
  it('error is explicit and keyboard-accessible retry is available when meaningful', () => {
    const retry = vi.fn()
    const region = mount(
      state({
        status: 'error',
        posts: [],
        errorCode: 'ZHIHU_RATE_LIMITED',
        errorStatus: 429,
        retryable: true,
        retry,
      }),
    )
    expect(region.getByRole('alert').textContent).toContain('加载失败')
    const button = region.getByRole('button', { name: '重试相关帖子' })
    button.focus()
    expect(document.activeElement).toBe(button)
    fireEvent.click(button)
    expect(retry).toHaveBeenCalledOnce()
  })
  it('non-retryable authentication error does not suggest OAuth or render a retry button', () => {
    const region = mount(state({ status: 'error', posts: [], errorStatus: 401, retryable: false }))
    expect(region.getByRole('alert').textContent).toContain('授权异常')
    expect(region.queryByRole('button')).toBeNull()
  })
  it('403 clearly reports access denied without suggesting OAuth or a server outage', () => {
    const region = mount(
      state({
        status: 'error',
        posts: [],
        errorStatus: 403,
        errorCode: 'ZHIHU_AUTH_FAILED',
        retryable: false,
      }),
    )
    const message = region.getByRole('alert').textContent
    expect(message).toContain('拒绝访问')
    expect(message).not.toMatch(/OAuth|登录|服务暂时不可用/)
    expect(region.queryByRole('button')).toBeNull()
  })
  it('defensively refuses invalid clickable URLs and never renders more than three', () => {
    const region = mount(
      state({
        posts: [
          { ...posts[0], id: 'bad', title: '危险链接', href: 'javascript:alert(1)' },
          ...posts,
          { ...posts[0], id: 'fourth' },
        ],
      }),
    )
    expect(region.queryByRole('link', { name: '危险链接' })).toBeNull()
    expect(region.getAllByRole('link')).toHaveLength(2)
  })
})
