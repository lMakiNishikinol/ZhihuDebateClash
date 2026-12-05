import { memo, useMemo, useState } from 'react'
import styles from '@/pages/RoomPage/RoomPage.module.css'
import { evidenceOf } from './evidence'

export interface CompassStance {
  id: string
  label: string
  sourceCount: number
}

interface CompassProps {
  stances: CompassStance[]
  selectedId?: string | null
  onSelect?: (stanceId: string) => void
}

/**
 * 观点罗盘。
 *
 * 外观照原型（同心环 + 扇区 + 中心议题 + 缩放），扇区颜色由「依据条数」决定：
 * >=2 绿、1 金、0 灰。
 *
 * 扇区可点：选中项用浅金描边标出（原型行为），并回调 onSelect 让左栏档案跟着换。
 * 键盘可达（Tab + Enter/Space）。
 */
export const Compass = memo(function Compass({
  stances,
  selectedId: controlledId = null,
  onSelect,
}: CompassProps) {
  const [zoom, setZoom] = useState(1)
  const [innerId, setInnerId] = useState<string | null>(null)
  const selectedId = controlledId ?? innerId

  const geometry = useMemo(() => {
    const total = Math.max(stances.length, 1)
    const ring = 60
    return stances.map((stance, index) => {
      const start = (index / total) * Math.PI * 2 - Math.PI / 2
      const end = ((index + 1) / total) * Math.PI * 2 - Math.PI / 2
      const mid = (start + end) / 2
      const large = end - start > Math.PI ? 1 : 0
      const arc = `M ${Math.cos(start) * 30} ${Math.sin(start) * 30} A 30 30 0 ${large} 1 ${Math.cos(end) * 30} ${Math.sin(end) * 30} L ${Math.cos(end) * ring} ${Math.sin(end) * ring} A ${ring} ${ring} 0 ${large} 0 ${Math.cos(start) * ring} ${Math.sin(start) * ring} Z`
      return { stance, arc, mid }
    })
  }, [stances])

  const select = (id: string) => {
    setInnerId(id)
    onSelect?.(id)
  }

  return (
    <div className={styles.compass}>
      <svg
        className={styles.compassSvg}
        viewBox="-100 -100 200 200"
        role="group"
        aria-label={`观点罗盘：${stances.length} 个观点，按依据条数着色`}
        style={{ transform: `scale(${zoom})` }}
      >
        {geometry.map(({ stance, arc, mid }) => {
          const active = stance.id === selectedId
          return (
            <g key={stance.id} data-evidence={evidenceOf(stance.sourceCount)}>
              <path
                d={arc}
                fill="var(--evidence)"
                opacity={active ? 1 : 0.72}
                stroke={active ? 'var(--room-gold-soft)' : 'var(--room-bg)'}
                strokeWidth={active ? 3 : 1.5}
                role="button"
                tabIndex={0}
                aria-pressed={active}
                aria-label={`${stance.label}，${stance.sourceCount} 条依据`}
                className={styles.compassSlice}
                onClick={() => select(stance.id)}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter' && event.key !== ' ') return
                  event.preventDefault()
                  select(stance.id)
                }}
              >
                <title>{`${stance.label}：${stance.sourceCount} 条依据`}</title>
              </path>
              <text
                x={Math.cos(mid) * 52}
                y={Math.sin(mid) * 52}
                fill="var(--room-bg)"
                fontSize={7}
                textAnchor="middle"
              >
                {stance.label.slice(0, 4)}
              </text>
            </g>
          )
        })}
        <circle r={26} fill="var(--room-panel-2)" stroke="var(--room-line)" />
        <text y={4} fill="var(--room-ink-soft)" fontSize={8} textAnchor="middle">
          议题
        </text>
      </svg>

      <div className={styles.compassControls}>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))}
          aria-label="缩小"
        >
          −
        </button>
        <button type="button" onClick={() => setZoom(1)} aria-label="重置缩放">
          重置
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, z + 0.15))}
          aria-label="放大"
        >
          ＋
        </button>
      </div>

      <ul className={styles.legend}>
        <li>
          <i data-evidence="strong" /> 有依据
        </li>
        <li>
          <i data-evidence="weak" /> 依据薄弱
        </li>
        <li>
          <i data-evidence="missing" /> 待补充
        </li>
      </ul>
    </div>
  )
})
