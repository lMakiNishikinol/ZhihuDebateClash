import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider, useLocation } from 'react-router'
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

/* ------------------------------------------------------------------ */
/* 子观点树导航（issue #12）：跨层级、跨分支都能点，URL 与选中态同步     */
/* ------------------------------------------------------------------ */

/**
 * 故意让两个分支下的子观点 id 重号（都是 `sv1`）：后端 AI 只保证分支内唯一，
 * 树和罗盘都必须按完整路径 `v1.sv1` / `v2.sv1` 认节点，不能拿裸 id 比。
 */
const treeRoot: NavNode = {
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
    {
      id: 'v2',
      label: '直接工作',
      evidence: 'weak',
      children: [{ id: 'sv1', label: '实践反馈', evidence: 'strong', children: [] }],
    },
  ],
}

/**
 * 照 RoomPage 的接法搭宿主：`focusId` 来自路径，`selectedId` 来自 `?seat=`。
 * 路由用一条 splat 承载所有层级，切层不会重挂组件，罗盘/树的模式选择能跨导航保留。
 */
function NavHost({ onNavigate }: { onNavigate: (hasSeat: boolean) => void }) {
  const location = useLocation()
  return (
    <DiscussionNav
      related={idleRelated}
      root={treeRoot}
      basePath="/topic/AI"
      selectedId={new URLSearchParams(location.search).get('seat')}
      focusId={location.pathname.split('/')[3] || undefined}
      onSelect={vi.fn()}
      onNavigate={onNavigate}
      onClose={vi.fn()}
    />
  )
}

function mountTree(initialEntry = '/topic/AI') {
  const onNavigate = vi.fn()
  const router = createMemoryRouter(
    [{ path: '/topic/AI/*', element: <NavHost onNavigate={onNavigate} /> }],
    { initialEntries: [initialEntry] },
  )
  render(<RouterProvider router={router} />)
  fireEvent.click(screen.getByRole('button', { name: '子观点树' }))
  return { router, onNavigate }
}

/** 树节点按可见标题取（标题后面跟着「子观点数」或 `·`） */
const treeLink = (label: string) => screen.getByRole('link', { name: new RegExp('^' + label) })

describe('DiscussionNav tree navigation', () => {
  it('每个展示出来的节点都是可点的真链接，href 指向它自己的层级', () => {
    mountTree()
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/topic/AI/v1',
      '/topic/AI/v1?seat=sv1',
      '/topic/AI/v1?seat=sv2',
      '/topic/AI/v2',
      '/topic/AI/v2?seat=sv1',
    ])
    expect(links.every((link) => link.tagName.toLowerCase() === 'a')).toBe(true)
    // 没有 disabled：展示出来就能点，也不靠 aria-disabled 假装
    expect(links.some((link) => link.hasAttribute('disabled'))).toBe(false)
    expect(links.some((link) => link.getAttribute('aria-disabled') === 'true')).toBe(false)
  })

  it('跨层级：从某个子观点直接点另一个主观点，进入那一层并丢掉旧 seat', async () => {
    const { router, onNavigate } = mountTree('/topic/AI/v1?seat=sv1')
    fireEvent.click(treeLink('直接工作'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/topic/AI/v2'))
    // seat 属于上一个分支，换主观点时必须清掉，否则会停在别人家的子观点上
    expect(router.state.location.search).toBe('')
    expect(onNavigate).toHaveBeenLastCalledWith(false)
    await waitFor(() => expect(treeLink('直接工作').getAttribute('aria-current')).toBe('true'))
    expect(treeLink('学历门槛').getAttribute('aria-current')).toBeNull()
  })

  it('跨分支：子观点 → 另一个主观点下重号的子观点，只亮真正进入的那一个', async () => {
    const { router, onNavigate } = mountTree('/topic/AI/v1?seat=sv1')
    fireEvent.click(treeLink('实践反馈'))
    await waitFor(() => expect(router.state.location.pathname).toBe('/topic/AI/v2'))
    expect(router.state.location.search).toBe('?seat=sv1')
    expect(onNavigate).toHaveBeenLastCalledWith(true)
    await waitFor(() => expect(treeLink('实践反馈').getAttribute('aria-current')).toBe('true'))
    // 两个分支的子观点 id 都是 sv1，裸 id 比会让「学历门槛」跟着一起亮
    expect(treeLink('学历门槛').getAttribute('aria-current')).toBeNull()
  })

  it('同分支：原地换子观点，路径不变只换 seat', async () => {
    const { router } = mountTree('/topic/AI/v1?seat=sv1')
    fireEvent.click(treeLink('转行成本'))
    await waitFor(() => expect(router.state.location.search).toBe('?seat=sv2'))
    expect(router.state.location.pathname).toBe('/topic/AI/v1')
    await waitFor(() => expect(treeLink('转行成本').getAttribute('aria-current')).toBe('true'))
    expect(treeLink('学历门槛').getAttribute('aria-current')).toBeNull()
  })

  it('再点一次本层主观点：清掉 seat 回到该层总览，高亮落回主观点', async () => {
    const { router } = mountTree('/topic/AI/v1?seat=sv2')
    fireEvent.click(treeLink('优先考研'))
    await waitFor(() => expect(router.state.location.search).toBe(''))
    expect(router.state.location.pathname).toBe('/topic/AI/v1')
    await waitFor(() => expect(treeLink('优先考研').getAttribute('aria-current')).toBe('true'))
    expect(treeLink('转行成本').getAttribute('aria-current')).toBeNull()
  })

  it('罗盘与树对同一节点的选中态一致（按路径，不按裸 id）', async () => {
    mountTree('/topic/AI/v2?seat=sv1')
    expect(treeLink('实践反馈').getAttribute('aria-current')).toBe('true')
    expect(treeLink('学历门槛').getAttribute('aria-current')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '观点罗盘' }))
    expect(screen.getByRole('link', { name: /^实践反馈，/ }).getAttribute('aria-current')).toBe(
      'true',
    )
    expect(
      screen.getByRole('link', { name: /^学历门槛，/ }).getAttribute('aria-current'),
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: '子观点树' }))
    expect(treeLink('实践反馈').getAttribute('aria-current')).toBe('true')
    expect(treeLink('学历门槛').getAttribute('aria-current')).toBeNull()
  })

  it('键盘可达：节点能被聚焦，Enter 走的就是原生 <a> 的 href', async () => {
    const { router } = mountTree()
    const link = treeLink('转行成本')
    link.focus()
    expect(document.activeElement).toBe(link)
    expect(link.tagName.toLowerCase()).toBe('a')
    expect(link.getAttribute('href')).toBe('/topic/AI/v1?seat=sv2')
    // 浏览器里对 <a href> 按 Enter 就是派发一次 click；jsdom 不实现这套默认行为，这里直接派发
    fireEvent.click(link)
    await waitFor(() => expect(router.state.location.search).toBe('?seat=sv2'))
    expect(router.state.location.pathname).toBe('/topic/AI/v1')
  })
})
