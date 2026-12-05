import { memo, useState } from 'react'
import styles from '@/pages/RoomPage/RoomPage.module.css'
import { evidenceOf } from './evidence'

export interface CompassStance {
  id: string
  label: string
  sourceCount: number
}

/**
 * 观点罗盘。
 *
 * 外观照原型（同心环 + 扇区 + 中心议题 + 缩放），扇区颜色由「依据条数」决定：
 * >=2 绿、1 金、0 灰。原型的三色是支持/反驳/待核实，我们没有极性数据，
 * 所以不冒充，图例里写明。
 *
 * 用 `memo` 包一层：座位数据是 useMemo 稳定的，切侧栏/切 tab 时不会重画 SVG。
 */
export const Compass = memo(function Compass({ stances }: { stances: CompassStance[] }) {
  const [zoom, setZoom] = useState(1)
  const total = Math.max(stances.length, 1)
  const radius = 78

  return (
    <div className={styles.compass}>
      <svg
        className={styles.compassSvg}
        viewBox="-100 -100 200 200"
        role="img"
        aria-label={`观点罗盘：${stances.length} 个观点，按依据条数着色`}
        style={{ transform: `scale(${zoom})` }}
      >
        {stances.map((stance, index) => {
          const start = (index / total) * Math.PI * 2 - Math.PI / 2
          const end = ((index + 1) / total) * Math.PI * 2 - Math.PI / 2
          const mid = (start + end) / 2
          const large = end - start > Math.PI ? 1 : 0
          const ring = radius - 18
          const arc = `M ${Math.cos(start) * 30} ${Math.sin(start) * 30} A 30 30 0 ${large} 1 ${
            Math.cos(end) * 30
          } ${Math.sin(end) * 30} L ${Math.cos(end) * ring} ${Math.sin(end) * ring} A ${ring} ${ring} 0 ${large} 0 ${
            Math.cos(start) * ring
          } ${Math.sin(start) * ring} Z`
          return (
            <g key={stance.id} data-evidence={evidenceOf(stance.sourceCount)}>
              <path d={arc} fill="var(--evidence)" opacity={0.85} />
              <title>{`${stance.label}：${stance.sourceCount} 条依据`}</title>
              <text
                x={Math.cos(mid) * 54}
                y={Math.sin(mid) * 54}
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
          <i data-evidence="strong" /> 有依据（≥2 条来源）
        </li>
        <li>
          <i data-evidence="weak" /> 依据薄弱（1 条）
        </li>
        <li>
          <i data-evidence="missing" /> 待补充（0 条）
        </li>
      </ul>
      <p className={styles.legendNote}>本议题没有支持/反驳关系数据，扇区只表达可核对程度。</p>
    </div>
  )
})
