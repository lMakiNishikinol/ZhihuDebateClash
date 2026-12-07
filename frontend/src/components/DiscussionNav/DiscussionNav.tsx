import { memo, useMemo, useState } from 'react'
import { useHref, useLinkClickHandler } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import styles from './DiscussionNav.module.css'

import type { EvidenceTier } from '@/utils/evidence'

import type { RelatedPostsResult } from '@/hooks/useRelatedPosts'
import { RelatedPosts, RoomOrnament } from '@/components/RelatedPosts/RelatedPosts'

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
  // 高亮按完整路径定位，不拿裸 id 比：AI 给的子观点 id 可能在不同大观点下重号
  const activeKey = useMemo(
    () => pickActiveKey(sectors, selectedId, focusId),
    [sectors, selectedId, focusId],
  )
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
                  const childId = pathIds[1]
                  return (
                    <CompassSector
                      key={sector.key}
                      d={sector.d}
                      label={sector.label}
                      evidence={sector.evidence}
                      active={activeKey === sector.key}
                      // 罗盘和树共用同一套地址规则；本分支内的节点也照常出链接，
                      // 这样「选中态」永远由 URL 决定，而不是两份互不相干的状态
                      to={nodeHref(basePath, pathIds)}
                      onActivate={() => onNavigate(Boolean(childId))}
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

            <RelatedPosts related={related} />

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
                  key={node.key}
                  className={styles.treeLine}
                  style={{ ['--depth' as string]: node.depth }}
                >
                  <TreeNodeLink
                    to={nodeHref(basePath, node.pathIds)}
                    current={node.key === activeKey}
                    onActivate={() => onNavigate(node.pathIds.length > 1)}
                  >
                    <i data-evidence={node.evidence} />
                    <span>{node.label}</span>
                    <small>{node.childCount || '·'}</small>
                  </TreeNodeLink>
                </div>
              ))}
            </div>

            <div className={styles.branchHeading}>
              {branch ? '本层子观点' : '主观点'} <span>{branches.length}</span>
            </div>
            <div className={styles.branchList}>
              {branches.map((node) => {
                // 同树的路径键：进了分支就是「大观点.子观点」，没进就是「大观点」
                const key = branch ? branch.id + '.' + node.id : node.id
                const current = key === activeKey
                return (
                  <Button
                    type="button"
                    variant="ghost"
                    key={key}
                    onClick={() => onSelect(node.id)}
                    data-current={current ? 'true' : undefined}
                    aria-pressed={current}
                    aria-label={'查看档案：' + node.label}
                  >
                    <small data-evidence={node.evidence}>{tierLabel(node.evidence)}</small>
                    <b>{node.label}</b>
                    {node.children.length ? <span>{node.children.length} 个子观点</span> : null}
                  </Button>
                )
              })}
            </div>
          </>
        )}
      </div>
    </aside>
  )
})

/**
 * 一个观点在房间里的地址。罗盘和子观点树都走这里，避免两处各写一份再走偏：
 *
 * - 主观点：`basePath/<parentId>` —— 进入这一层，看它下面的子观点；
 * - 子观点：`basePath/<parentId>?seat=<childId>` —— 进入所属主观点并选中该子观点。
 *
 * 再深的层（罗盘第 3、4 环）没有独立路由，仍然落在所属主观点那一层。
 */
function nodeHref(basePath: string, pathIds: string[]): string {
  const [parentId, childId] = pathIds
  if (!parentId) return basePath
  const parent = basePath + '/' + encodeURIComponent(parentId)
  return childId ? parent + '?seat=' + encodeURIComponent(childId) : parent
}

/**
 * 罗盘上该点亮哪一块。
 *
 * 后端/AI 给的子观点 id 不保证全局唯一（很常见：每个大观点下都从 sv1 重新编号），
 * 拿裸 id 比会让同一层里同名的几块一起亮。这里按完整路径定位：
 * 有 focusId 时优先取本分支下面那一块，否则退回第一条同名路径。
 */
function pickActiveKey(
  sectors: Sector[],
  selectedId: string | null,
  focusId?: string,
): string | undefined {
  if (!selectedId) {
    return sectors.find((sector) => sector.pathIds.length === 1 && sector.pathIds[0] === focusId)
      ?.key
  }
  const hits = sectors.filter((sector) => sector.pathIds[sector.pathIds.length - 1] === selectedId)
  const scoped = focusId ? hits.find((sector) => sector.pathIds[0] === focusId) : undefined
  return (scoped ?? hits[0])?.key
}

function tierLabel(tier: EvidenceTier): string {
  if (tier === 'strong') return '2 条以上来源'
  if (tier === 'weak') return '1 条来源'
  return '暂无来源'
}

interface TreeNodeLinkProps {
  to: string
  current: boolean
  onActivate: () => void
  children: React.ReactNode
}

/**
 * 子观点树的一个节点：原生 `<a>` + 应用内跳转。
 *
 * 这里不用 `NavLink`：它按「路径前缀」自己判 active 并写 `aria-current`，
 * 同一层里只有 `?seat=` 不同的节点会一起亮；树的选中态必须按完整路径算，
 * 所以和罗盘一样用 `useHref` + `useLinkClickHandler`。
 *
 * 真链接带来原型里没有的能力：右键/中键新开、Tab 聚焦、Enter 跟随 href。
 * `useLinkClickHandler` 只在普通左键时接管，带修饰键的点击仍然交给浏览器。
 */
function TreeNodeLink({ to, current, onActivate, children }: TreeNodeLinkProps) {
  const href = useHref(to)
  const handleClick = useLinkClickHandler(to)

  return (
    <a
      href={href}
      data-current={current ? 'true' : undefined}
      aria-current={current ? 'true' : undefined}
      onClick={(event) => {
        onActivate()
        handleClick(event)
      }}
    >
      {children}
    </a>
  )
}

interface CompassSectorProps {
  d: string
  label: string
  evidence: EvidenceTier
  active: boolean
  to: string
  onActivate: () => void
}

function CompassSector({ d, label, evidence, active, to, onActivate }: CompassSectorProps) {
  const href = useHref(to)
  const handleClick = useLinkClickHandler(to)

  const activate = (event: React.MouseEvent<SVGPathElement>) => {
    onActivate()
    handleClick(event as unknown as React.MouseEvent<HTMLAnchorElement>)
  }

  return (
    <path
      d={d}
      data-evidence={evidence}
      data-active={active ? 'true' : undefined}
      data-href={href}
      className={styles.sector}
      tabIndex={0}
      role="link"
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
  /** 完整路径，例如 `['v1', 'sv1']`：后端 id 可能重号，路径才是唯一身份 */
  pathIds: string[]
  /** `pathIds.join('.')`，和罗盘 Sector.key 同一套键，选中态只比它 */
  key: string
  label: string
  evidence: EvidenceTier
  depth: number
  childCount: number
}

/** 子观点树：只展开到二层，和原型的 `depth<2` 策略一致 */
function flatten(root: NavNode, depth: number): FlatNode[] {
  const rows: FlatNode[] = []
  const walk = (node: NavNode, level: number, parentPath: string[]) => {
    const pathIds = [...parentPath, node.id]
    rows.push({
      pathIds,
      key: pathIds.join('.'),
      label: node.label,
      evidence: node.evidence,
      depth: level,
      childCount: node.children.length,
    })
    if (level >= 2) return
    node.children.forEach((child) => walk(child, level + 1, pathIds))
  }
  root.children.forEach((child) => walk(child, depth + 1, []))
  return rows
}
