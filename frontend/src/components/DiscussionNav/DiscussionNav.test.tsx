import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router'
import { DiscussionNav } from './DiscussionNav'
import type { NavNode } from './DiscussionNav'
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

/* ------------------------------------------------------------------ */
/* 罗盘交互（issue #11）：可聚焦、Enter/Space 能激活、焦点样式契约        */
/* ------------------------------------------------------------------ */

const navRoot: NavNode = {
  id: 'root',
  label: 'AI',
  evidence: 'strong',
  children: [
    {
      id: 'v1',
      label: '优先考研',
      evidence: 'strong',
      children: [
        { id: 'sv1', label: '学历门槛', evidence: 'weak', children: [] },
        { id: 'sv2', label: '转行成本', evidence: 'missing', children: [] },
      ],
    },
    { id: 'v2', label: '直接工作', evidence: 'weak', children: [] },
  ],
}

/** 罗盘模式不渲染相关帖子的链接，`getAllByRole('link')` 里就只有扇区 */
const idleRelated: RelatedPostsResult = {
  status: 'idle',
  posts: [],
  query: 'AI',
  retryable: false,
  retry: vi.fn(),
}

function mountCompass(initialEntry = '/topic/AI') {
  const nav = (
    <DiscussionNav
      related={idleRelated}
      root={navRoot}
      basePath="/topic/AI"
      selectedId={null}
      onSelect={vi.fn()}
      onNavigate={vi.fn()}
      onClose={vi.fn()}
    />
  )
  const router = createMemoryRouter(
    [
      { path: '/topic/AI', element: nav },
      { path: '/topic/AI/:viewpointId', element: nav },
    ],
    { initialEntries: [initialEntry] },
  )
  render(<RouterProvider router={router} />)
  return router
}

/** 从 CSS 模块源码里取出「选择器列表精确包含 selector」的规则体；先去掉注释避免误命中说明文字 */
function ruleBodies(css: string, selector: string): string[] {
  const source = css.replace(/\/\*[\s\S]*?\*\//g, '')
  const bodies: string[] = []
  for (const match of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = match[1]!.split(',').map((item) => item.trim())
    if (selectors.includes(selector)) bodies.push(match[2]!)
  }
  return bodies
}

describe('DiscussionNav compass', () => {
  it('sectors and the center entry are keyboard focusable', () => {
    mountCompass()
    const sectors = screen.getAllByRole('link')
    expect(sectors).toHaveLength(4)
    for (const sector of sectors) {
      expect(sector.tagName.toLowerCase()).toBe('path')
      expect(sector.getAttribute('tabindex')).toBe('0')
    }
    // 第 1 层没有 focusId，中心「议题」此时是 role=button，同样可聚焦
    const center = screen.getByRole('button', { name: /回到议题全景/ })
    expect(center.tagName.toLowerCase()).toBe('g')
    expect(center.getAttribute('tabindex')).toBe('0')

    const first = screen.getByRole('link', { name: /^优先考研，/ })
    first.focus()
    expect(document.activeElement).toBe(first)
  })

  it('Enter activates the focused sector and routes to that viewpoint', async () => {
    const router = mountCompass()
    const sector = screen.getByRole('link', { name: /^优先考研，/ })
    sector.focus()
    expect(document.activeElement).toBe(sector)
    fireEvent.keyDown(sector, { key: 'Enter' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/topic/AI/v1'))
  })

  it('Space activates the focused sector and routes to the sub-viewpoint seat', async () => {
    const router = mountCompass()
    const subSector = screen.getByRole('link', { name: /^学历门槛，/ })
    subSector.focus()
    fireEvent.keyDown(subSector, { key: ' ' })
    await waitFor(() => expect(router.state.location.pathname).toBe('/topic/AI/v1'))
    expect(router.state.location.search).toBe('?seat=sv1')
  })

  it('mouse click keeps working and does not need an extra focus step', async () => {
    const router = mountCompass()
    fireEvent.click(screen.getByRole('link', { name: /^直接工作，/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/topic/AI/v2'))
  })

  /**
   * 鼠标点击后浏览器只匹配 `:focus`（不匹配 `:focus-visible`），UA 的
   * `:focus { outline: auto }` 会沿元素外接矩形画一圈；只写 `:focus-visible` 挡不住。
   * jsdom 不算样式，所以这里直接校验 CSS 模块里的焦点契约。
   */
  it('focus styles kill the UA outline on :focus and keep a contour ring', () => {
    // Vitest 的模块 URL 不是 file: 协议，这里按项目根（frontend/）定位 CSS 模块源码
    const css = readFileSync(
      resolve(process.cwd(), 'src/components/DiscussionNav/DiscussionNav.module.css'),
      'utf-8',
    )

    const sectorFocus = ruleBodies(css, '.sector:focus')
    expect(sectorFocus.length).toBeGreaterThan(0)
    expect(sectorFocus.some((body) => /outline:\s*none/.test(body))).toBe(true)

    const centerFocus = ruleBodies(css, '.centerGroup:focus')
    expect(centerFocus.length).toBeGreaterThan(0)
    expect(centerFocus.some((body) => /outline:\s*none/.test(body))).toBe(true)

    // 键盘焦点仍然要有明确的、沿扇区轮廓的描边，并且继续把 outline 清零
    const focusVisible = ruleBodies(css, '.sector:focus-visible')
    expect(focusVisible.some((body) => /stroke:\s*var\(--room-gold-soft\)/.test(body))).toBe(true)
    // 键盘焦点块里也不允许再把 outline 打开
    const outlineDecls = focusVisible.flatMap((body) => body.match(/outline\s*:[^;]+/g) ?? [])
    expect(outlineDecls.every((decl) => decl.includes('none'))).toBe(true)

    // 当前选中扇区的 1.4px 描边不能盖掉焦点描边
    const focusedActive = ruleBodies(css, ".sector:focus-visible[aria-current='true']")
    expect(focusedActive.some((body) => /stroke-width:\s*3/.test(body))).toBe(true)
  })
})
