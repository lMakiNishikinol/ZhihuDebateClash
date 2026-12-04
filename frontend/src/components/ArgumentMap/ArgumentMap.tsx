import styles from './ArgumentMap.module.css'

/** 一个立场在图上的一条理由。 */
export interface MapReason {
  id: string
  /** 理由短句，选中时画进提示框 */
  text: string
}

/** 一个立场及其理由。原型最多三条立场、每条最多四条理由。 */
export interface MapStance {
  id: string
  /** 圆里显示的两个字（原型是「应该」「不应该」「视情况」） */
  short: string
  tone: 'pro' | 'con' | 'neutral'
  reasons: MapReason[]
}

interface ArgumentMapProps {
  /** 中心命题方块的文字，原型是「命题」 */
  claimLabel?: string
  stances: MapStance[]
  /** 当前选中的理由，画粗描边并在右侧显示文字 */
  selectedReasonId?: string | null
  onSelectReason?: (stanceId: string, reasonId: string) => void
}

/** 原型里的立场纵向位置 */
const STANCE_Y = [54, 162, 258] as const
/** 原型里的配色，按 tone 取 */
const TONE_COLOR: Record<MapStance['tone'], string> = {
  pro: 'var(--stance-pro)',
  con: 'var(--stance-con)',
  neutral: 'var(--stance-neutral)',
}
const REASON_GAP = 24

/**
 * 论证地图。
 *
 * 坐标、路径控制点、描边宽度取自 PM 原型
 * （docs/frontend-layout/proto-src/3-argument-tree.svg），不要凭感觉改。
 * 唯一改动：立场圆由 r=26 放大到 r=30、连线端点由 164/216 收到 160/220，
 * 因为真实立场名是 3–4 个汉字，原型里的「应该/不应该」只需两个字宽。
 * 原型约定：大圆是立场、小圆是理由、虚线空心圆是对理由的回应；
 * 只画图形，文字在选中时才显示。
 */
export function ArgumentMap({
  claimLabel = '命题',
  stances,
  selectedReasonId = null,
  onSelectReason,
}: ArgumentMapProps) {
  const shown = stances.slice(0, STANCE_Y.length)

  return (
    <svg
      className={styles.map}
      viewBox="0 0 640 300"
      role="img"
      aria-label={`论证地图：一个中心命题、${shown.length} 个立场及各自的理由`}
    >
      <g className={styles.links} fill="none" strokeWidth={2}>
        {shown.map((stance, index) => {
          const stanceY = STANCE_Y[index]
          const count = stance.reasons.length

          return (
            <g key={stance.id}>
              {/* 命题 → 立场：中间那条是直线，上下两条是贝塞尔 */}
              <path
                d={index === 1 ? `M90,162 H160` : `M90,162 C130,162 130,${stanceY} 160,${stanceY}`}
                stroke="var(--stance-neutral)"
              />
              {stance.reasons.map((reason, reasonIndex) => {
                const reasonY = toReasonYs(stanceY, count)[reasonIndex]
                return (
                  <path
                    key={reason.id}
                    d={`M220,${stanceY} C260,${stanceY} 280,${reasonY} 322,${reasonY}`}
                    stroke={TONE_COLOR[stance.tone]}
                  />
                )
              })}
              <title>{`${stance.short}，${count} 条理由`}</title>
            </g>
          )
        })}
      </g>

      {/* 中心命题 */}
      <g>
        <rect x={10} y={147} width={80} height={30} rx={8} fill="var(--foreground)" />
        <text x={50} y={166} fontSize={12} fill="var(--card)" textAnchor="middle">
          {claimLabel}
        </text>
      </g>

      {shown.map((stance, index) => {
        const stanceY = STANCE_Y[index]
        const ys = toReasonYs(stanceY, stance.reasons.length)

        return (
          <g key={stance.id} data-stance={stance.tone}>
            <circle cx={190} cy={stanceY} r={30} fill="var(--stance)" />
            <text x={190} y={stanceY + 4} fontSize={12} fill="var(--card)" textAnchor="middle">
              {stance.short}
            </text>

            {stance.reasons.map((reason, reasonIndex) => {
              const reasonY = ys[reasonIndex]
              const selected = reason.id === selectedReasonId
              return (
                <g key={reason.id}>
                  <circle cx={330} cy={reasonY} r={8} fill="var(--stance)" />
                  {onSelectReason ? (
                    <circle
                      cx={330}
                      cy={reasonY}
                      r={13}
                      fill="transparent"
                      className={styles.hit}
                      role="button"
                      tabIndex={0}
                      aria-label={`选择理由：${reason.text}`}
                      onClick={() => onSelectReason(stance.id, reason.id)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return
                        event.preventDefault()
                        onSelectReason(stance.id, reason.id)
                      }}
                    />
                  ) : null}
                  {selected ? (
                    <>
                      <circle
                        cx={330}
                        cy={reasonY}
                        r={13}
                        fill="none"
                        stroke="var(--foreground)"
                        strokeWidth={3}
                      />
                      <rect
                        x={440}
                        y={reasonY - 16}
                        width={190}
                        height={44}
                        rx={6}
                        fill="var(--card)"
                        stroke="var(--foreground)"
                      />
                      {wrapLabel(reason.text).map((line, lineIndex) => (
                        <text
                          key={line}
                          x={450}
                          y={reasonY + 2 + lineIndex * 16}
                          fontSize={12}
                          fill="var(--foreground)"
                        >
                          {line}
                        </text>
                      ))}
                    </>
                  ) : null}
                </g>
              )
            })}
          </g>
        )
      })}
    </svg>
  )
}

/**
 * 理由的纵向坐标。
 *
 * 原型里四条理由相对立场是 -36/-12/+12/+36，即按 24 间距围绕立场中心排布、
 * 理由少时同样居中：y = 立场y - (n-1)*12 + k*24。
 */
function toReasonYs(stanceY: number, count: number): number[] {
  return Array.from(
    { length: count },
    (_, index) => stanceY - (count - 1) * 12 + index * REASON_GAP,
  )
}

/** 提示框只有两行位置，按 10 字折行，超出用省略号 */
function wrapLabel(text: string, perLine = 10): string[] {
  const chars = Array.from(text)
  if (chars.length <= perLine) return [text]
  const second = chars.slice(perLine)
  const secondLine =
    second.length > perLine ? `${second.slice(0, perLine - 1).join('')}…` : second.join('')
  return [chars.slice(0, perLine).join(''), secondLine]
}
