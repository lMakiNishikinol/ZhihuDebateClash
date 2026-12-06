import { memo, useMemo, useState } from 'react'
import { useHref, useLinkClickHandler } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import styles from './DiscussionNav.module.css'

import type { EvidenceTier } from '@/utils/evidence'

import type { RelatedPostsResult } from '@/hooks/useRelatedPosts'
import { zhihuPostUrl } from '@/api/topics/relatedPostsApi'

export interface NavNode {
  id: string
  label: string
  evidence: EvidenceTier
  children: NavNode[]
}

export type NavMode = 'compass' | 'tree'

interface DiscussionNavProps {
  /** 根节点（议题） */
  root: NavNode
  /** 议题地址前缀，用来把「当前桌的观点」做成链接 */
  basePath: string
  /** 外层追加的类名，房间页在窄屏用它把整栏变成抽屉 */
  className?: string
  /** 相关帖子的完整请求状态，不影响罗盘状态。 */
  related: RelatedPostsResult
  /** 当前选中的节点 id */
  selectedId: string | null
  /** 已进入的主观点。此层的子观点在原地切换。 */
  focusId?: string
  onSelect: (nodeId: string | null) => void
  onNavigate: (hasSeat: boolean) => void
  onClose: () => void
}

/**
 * 讨论导航栏。
 *
 * 结构照原型 `roundtable-room.js` 的 `right-sidebar`：标题 + 关闭、
 * `观点罗盘 / 子观点树` 两个模式、右侧滚动区里放罗盘或树、
 * 罗盘下方缩放三键与图例、`当前桌的观点` 列表、底部说明。
 *
 * 罗盘是**递归多环**：第 N 层环半径 `28+(N-1)*28` 到 `54+(N-1)*28`，
 * 与原型 `wedge(160,160,…)` 完全一致；每块可点、Tab 可达、选中浅金描边。
 *
 * 唯一有意偏离：原型三色代表「支持/反驳/待核实」，后端没有关系数据，
 * 这里同位置同形状，但语义换成依据条数三档，图例写明。
 */
export const DiscussionNav = memo(function DiscussionNav({
  root,
  selectedId,
  focusId,
  onSelect,
  onNavigate,
  onClose,
  basePath,
  className,
  related,
}: DiscussionNavProps) {
  const [mode, setMode] = useState<NavMode>('compass')
  const [zoom, setZoom] = useState(1)

  const { sectors, maxLevel } = useMemo(() => buildSectors(root), [root])
  // 罗盘按实际层数裁 viewBox：层少的时候也占满面板，不留一圈空黑
  const outerR = 54 + (maxLevel - 1) * 28 + 8
  const viewBox = `${160 - outerR} ${160 - outerR} ${outerR * 2} ${outerR * 2}`
  const branch = root.children.find((node) => node.id === focusId)
  const branches = branch?.children ?? root.children

  return (
    <aside
      id="room-nav"
      className={className ? `${styles.nav} ${className}` : styles.nav}
      aria-label="观点导航"
    >
      <div className={styles.heading}>
        <span>讨论导航</span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="关闭右侧边栏">
          ×
        </button>
      </div>

      <div className={styles.modes}>
        <button
          type="button"
          data-active={mode === 'compass' ? 'true' : undefined}
          aria-pressed={mode === 'compass'}
          onClick={() => setMode('compass')}
        >
          观点罗盘
        </button>
        <button
          type="button"
          data-active={mode === 'tree' ? 'true' : undefined}
          aria-pressed={mode === 'tree'}
          onClick={() => setMode('tree')}
        >
          子观点树
        </button>
      </div>

      <div className={styles.scroll}>
        {mode === 'compass' ? (
          <>
            <div className={styles.compass} style={{ ['--map-zoom' as string]: zoom }}>
              <svg viewBox={viewBox} role="group" aria-label="全局观点罗盘">
                {sectors.map(({ pathIds, ...sector }) => {
                  const parentId = pathIds[0]!
                  const childId = pathIds[1]
                  const parentPath = basePath + '/' + encodeURIComponent(parentId)
                  const to =
                    parentId === focusId
                      ? undefined
                      : parentPath + (childId ? '?seat=' + encodeURIComponent(childId) : '')
                  return (
                    <CompassSector
                      key={sector.key}
                      d={sector.d}
                      label={sector.label}
                      evidence={sector.evidence}
                      active={
                        selectedId
                          ? (childId ?? parentId) === selectedId
                          : !childId && parentId === focusId
                      }
                      to={to}
                      onActivate={() =>
                        to ? onNavigate(Boolean(childId)) : onSelect(childId ?? null)
                      }
                    />
                  )
                })}
                {Array.from({ length: maxLevel }, (_, index) => 54 + index * 28).map((radius) => (
                  <circle
                    key={radius}
                    cx={160}
                    cy={160}
                    r={radius}
                    className={styles.ring}
                    aria-hidden="true"
                  />
                ))}
                {/* 刻度：72 格，每 5° 一格，凑成一块像方向盘的表盘 */}
                <g className={styles.ticks} aria-hidden="true">
                  {Array.from({ length: 72 }, (_, index) => {
                    const angle = (index * 5 - 90) * (Math.PI / 180)
                    const long = index % 6 === 0
                    const outer = outerR - 1
                    const inner = outerR - (long ? 9 : 5)
                    return (
                      <line
                        key={index}
                        x1={160 + inner * Math.cos(angle)}
                        y1={160 + inner * Math.sin(angle)}
                        x2={160 + outer * Math.cos(angle)}
                        y2={160 + outer * Math.sin(angle)}
                      />
                    )
                  })}
                </g>
                <CompassCenter
                  to={focusId ? basePath : undefined}
                  label={root.label}
                  onActivate={() => (focusId ? onNavigate(false) : onSelect(null))}
                />
              </svg>
            </div>

            <div className={styles.tools}>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, z - 0.2))}
                aria-label="缩小罗盘"
              >
                −
              </button>
              <button type="button" onClick={() => setZoom(1)}>
                重置
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(2, z + 0.2))}
                aria-label="放大罗盘"
              >
                ＋
              </button>
            </div>

            <section
              aria-label="相关帖子"
              aria-busy={related.status === 'loading'}
              className={styles.related}
            >
              {related.status === 'error' ? (
                <div role="alert" className={styles.relatedError}>
                  <p>{relatedError(related)}</p>
                  {related.retryable && (
                    <button type="button" onClick={related.retry}>
                      重试相关帖子
                    </button>
                  )}
                </div>
              ) : related.status === 'ready' && related.mode ? (
                <>
                  <p
                    role="status"
                    className={styles.relatedMode}
                    title={
                      related.generatedAt
                        ? `检索时间：${new Date(related.generatedAt).toLocaleString('zh-CN')}`
                        : undefined
                    }
                  >
                    {related.mode === 'live'
                      ? '实时检索'
                      : related.mode === 'mock'
                        ? '演示数据'
                        : '兜底数据'}
                  </p>
                  <div className={styles.branchList}>
                    {related.posts.slice(0, 3).map((post) =>
                      related.mode !== 'mock' && zhihuPostUrl(post.href, post.type) ? (
                        <a
                          key={post.id}
                          href={zhihuPostUrl(post.href, post.type)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={post.title}
                        >
                          <small>{post.meta}</small>
                          <b>{post.title}</b>
                          <span aria-hidden="true">↗</span>
                        </a>
                      ) : (
                        <div key={post.id} className={styles.relatedCard}>
                          <small>{post.meta}</small>
                          <b>{post.title}</b>
                        </div>
                      ),
                    )}
                  </div>
                </>
              ) : null}
            </section>

            <div className={styles.legend}>
              <span>
                <i data-evidence="strong" /> 2 条以上
              </span>
              <span>
                <i data-evidence="weak" /> 1 条来源
              </span>
              <span>
                <i data-evidence="missing" /> 暂无来源
              </span>
            </div>

            <RoomOrnament />
          </>
        ) : (
          <>
            <div className={styles.tree}>
              {flatten(root, 0).map((node) => (
                <div
                  key={node.id}
                  className={styles.treeLine}
                  style={{ ['--depth' as string]: node.depth }}
                >
                  <button
                    type="button"
                    disabled={!branches.some((item) => item.id === node.id)}
                    data-current={node.id === selectedId ? 'true' : undefined}
                    aria-current={node.id === selectedId ? 'true' : undefined}
                    onClick={() => onSelect(node.id)}
                  >
                    <i data-evidence={node.evidence} />
                    <span>{node.label}</span>
                    <small>{node.childCount || '·'}</small>
                  </button>
                </div>
              ))}
            </div>

            <div className={styles.branchHeading}>
              {branch ? '本层子观点' : '主观点'} <span>{branches.length}</span>
            </div>
            <div className={styles.branchList}>
              {branches.map((node) => (
                <Button
                  type="button"
                  variant="ghost"
                  key={node.id}
                  onClick={() => onSelect(node.id)}
                  data-current={node.id === selectedId ? 'true' : undefined}
                  aria-pressed={node.id === selectedId}
                  aria-label={'查看档案：' + node.label}
                >
                  <small data-evidence={node.evidence}>{tierLabel(node.evidence)}</small>
                  <b>{node.label}</b>
                  {node.children.length ? <span>{node.children.length} 个子观点</span> : null}
                </Button>
              ))}
            </div>
          </>
        )}
      </div>
    </aside>
  )
})

/**
 * 相关帖子位空着时的无字装饰。
 *
 * 图形改自 tabler/icons（MIT）的 orbit：一条闭合轨道、同心圆与中心点，呼应罗盘与圆桌。
 * 原图轨道开了一道口子，放大后像断线，这里补成完整椭圆并撑满栏宽，静止不承载任何信息。
 * https://github.com/tabler/tabler-icons/blob/main/icons/outline/orbit.svg
 */
function RoomOrnament() {
  return (
    <div className={styles.ornament} aria-hidden="true" data-testid="room-ornament">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.35}>
        <g className={styles.ornamentTurn}>
          <ellipse cx="12" cy="12" rx="11.2" ry="7.2" />
          <circle cx="12" cy="12" r="4.6" />
          <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
        </g>
      </svg>
    </div>
  )
}

function tierLabel(tier: EvidenceTier): string {
  if (tier === 'strong') return '2 条以上来源'
  if (tier === 'weak') return '1 条来源'
  return '暂无来源'
}

interface CompassSectorProps {
  d: string
  label: string
  evidence: EvidenceTier
  active: boolean
  to?: string
  onActivate: () => void
}

function CompassSector({ d, label, evidence, active, to, onActivate }: CompassSectorProps) {
  const href = useHref(to ?? '.')
  const handleClick = useLinkClickHandler(to ?? '.')

  const activate = (event: React.MouseEvent<SVGPathElement>) => {
    onActivate()
    if (to) handleClick(event as unknown as React.MouseEvent<HTMLAnchorElement>)
  }

  return (
    <path
      d={d}
      data-evidence={evidence}
      data-active={active ? 'true' : undefined}
      data-href={to ? href : undefined}
      className={styles.sector}
      tabIndex={0}
      role={to ? 'link' : 'button'}
      aria-current={active ? 'true' : undefined}
      aria-label={label}
      onClick={activate}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        // 键盘激活等同点击：派发一次原生 click，让 useLinkClickHandler 收到 MouseEvent
        event.currentTarget.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
        )
      }}
    >
      <title>{label}</title>
    </path>
  )
}

interface CompassCenterProps {
  to?: string
  label: string
  onActivate: () => void
}

function CompassCenter({ to, label, onActivate }: CompassCenterProps) {
  const href = useHref(to ?? '.')
  const handleClick = useLinkClickHandler(to ?? '.')

  const activate = (event: React.MouseEvent<SVGGElement>) => {
    onActivate()
    if (to) handleClick(event as unknown as React.MouseEvent<HTMLAnchorElement>)
  }

  return (
    <g
      className={styles.centerGroup}
      role={to ? 'link' : 'button'}
      tabIndex={0}
      aria-label={`回到议题全景：${label}`}
      data-href={to ? href : undefined}
      onClick={activate}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        event.currentTarget.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }),
        )
      }}
    >
      <circle cx={160} cy={160} r={25} className={styles.center} />
      <text x={160} y={164} textAnchor="middle" pointerEvents="none">
        议题
      </text>
      <title>回到议题全景（第 1 层）</title>
    </g>
  )
}

interface Sector {
  key: string
  d: string
  label: string
  evidence: EvidenceTier
  pathIds: string[]
}

/**
 * 把节点树摊成扇区。
 *
 * 几何与原型一致：中心 (160,160)，第 level 层环从 `28+(level-1)*28` 到
 * `54+(level-1)*28`，每层按子节点数等分角度，首层从 -90° 起。
 */
function buildSectors(root: NavNode): { sectors: Sector[]; maxLevel: number } {
  const sectors: Sector[] = []
  let maxLevel = 1

  const draw = (node: NavNode, pathIds: string[], start: number, end: number, level: number) => {
    if (level > 4 || node.children.length === 0) return
    maxLevel = Math.max(maxLevel, level)
    const part = (end - start) / node.children.length
    node.children.forEach((child, index) => {
      const a1 = start + index * part
      const a2 = a1 + part
      const nextPath = [...pathIds, child.id]
      sectors.push({
        key: nextPath.join('.'),
        d: wedge(160, 160, 28 + (level - 1) * 28, 54 + (level - 1) * 28, a1, a2),
        label: `${child.label}，${tierLabel(child.evidence)}`,
        evidence: child.evidence,
        pathIds: nextPath,
      })
      draw(child, nextPath, a1, a2, level + 1)
    })
  }

  draw(root, [], -90, 270, 1)
  return { sectors, maxLevel }
}

/** 环形扇区路径：内半径 r1、外半径 r2、角度 a1→a2（度） */
function wedge(cx: number, cy: number, r1: number, r2: number, a1: number, a2: number): string {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const p = (r: number, a: number) =>
    `${(cx + r * Math.cos(rad(a))).toFixed(2)} ${(cy + r * Math.sin(rad(a))).toFixed(2)}`
  const large = a2 - a1 > 180 ? 1 : 0
  return `M ${p(r2, a1)} A ${r2} ${r2} 0 ${large} 1 ${p(r2, a2)} L ${p(r1, a2)} A ${r1} ${r1} 0 ${large} 0 ${p(r1, a1)} Z`
}

interface FlatNode {
  id: string
  label: string
  evidence: EvidenceTier
  depth: number
  childCount: number
}

/** 子观点树：只展开到二层，和原型的 `depth<2` 策略一致 */
function flatten(root: NavNode, depth: number): FlatNode[] {
  const rows: FlatNode[] = []
  const walk = (node: NavNode, level: number) => {
    rows.push({
      id: node.id,
      label: node.label,
      evidence: node.evidence,
      depth: level,
      childCount: node.children.length,
    })
    if (level >= 2) return
    node.children.forEach((child) => walk(child, level + 1))
  }
  root.children.forEach((child) => walk(child, depth + 1))
  return rows
}

function relatedError(state: RelatedPostsResult): string {
  if (state.errorStatus === 400 || state.errorCode === 'INVALID_REQUEST')
    return '相关帖子加载失败：议题参数无效，请修改问题。'
  if (state.errorStatus === 403)
    return '相关帖子加载失败：知乎拒绝访问该内容，请联系后端确认访问权限。'
  if (state.errorStatus === 401 || state.errorCode === 'ZHIHU_AUTH_FAILED')
    return '相关帖子加载失败：知乎内容授权异常，请联系后端确认。'
  if (state.errorStatus === 429 || state.errorCode === 'ZHIHU_RATE_LIMITED')
    return '相关帖子加载失败：知乎请求过于频繁，请稍后重试。'
  if (state.errorCode === 'REQUEST_TIMEOUT') return '相关帖子加载失败：请求超时。'
  if (state.errorCode === 'NETWORK_ERROR') return '相关帖子加载失败：网络连接异常。'
  if (state.errorCode === 'MALFORMED_RESPONSE') return '相关帖子加载失败：返回的数据格式无效。'
  return '相关帖子加载失败：服务暂时不可用。'
}
