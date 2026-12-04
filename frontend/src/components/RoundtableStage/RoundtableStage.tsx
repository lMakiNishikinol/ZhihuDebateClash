import { KANSHAN_IMAGES, STAGE_MAX_VIEWPOINTS, STAGE_SEATS } from '@/constants/app'
import type { ViewpointTone } from '@/utils/roundtableViewModel'
import styles from './RoundtableStage.module.css'

/** 圆桌上的一位角色：一个观点 + 一句短归纳。 */
export interface RoundtableRole {
  id: string
  /** 观点短名，作为气泡里的立场标签 */
  label: string
  /** 气泡正文，建议用 `ViewpointView.headline` */
  bubble: string
  tone: ViewpointTone
}

interface RoundtableStageProps {
  /** 真实观点角色。空数组时渲染装饰态：只摆角色，不伪造任何观点气泡。 */
  roles?: RoundtableRole[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  /** 场景提示，出现在顶部右侧与底部。 */
  hint: string
  /** 顶部左侧的场景编号。 */
  sceneLabel?: string
  /** 底部右侧的计数说明。 */
  footnote?: string
  /** 加载态：给角色加一点呼吸感，`prefers-reduced-motion` 下自动关闭。 */
  busy?: boolean
}

/**
 * 2.5D 刘看山圆桌场景。
 *
 * 纯 CSS/SVG 绘制场景（雨窗、吊灯、桌面），角色用官方 GIF 素材。
 * 装饰态与真实观点态共用一套构图：**没有来源的角色不发气泡**，
 * 避免把装饰当成真实观点。
 *
 * 键盘：角色是真实的 `button`，Tab 可逐个聚焦，Enter/Space 选中。
 */
export function RoundtableStage({
  roles = [],
  selectedId = null,
  onSelect,
  hint,
  sceneLabel = 'ROUND TABLE / 01',
  footnote,
  busy = false,
}: RoundtableStageProps) {
  const seats = roles.slice(0, STAGE_MAX_VIEWPOINTS)
  const isDecorative = seats.length === 0
  const seatCount = isDecorative ? 3 : seats.length

  return (
    <section
      className={styles.stage}
      data-count={seatCount}
      data-busy={busy ? 'true' : undefined}
      aria-label={isDecorative ? '圆桌场景（装饰）' : '圆桌观点场景'}
    >
      <div className={styles.sky} aria-hidden="true" />

      <div className={styles.window} aria-hidden="true">
        <span className={styles.rainLine} data-rain="1" />
        <span className={styles.rainLine} data-rain="2" />
        <span className={styles.rainLine} data-rain="3" />
        <span className={styles.windowLight} data-light="1" />
        <span className={styles.windowLight} data-light="2" />
        <span className={styles.windowLight} data-light="3" />
      </div>

      <div className={styles.lamp} aria-hidden="true">
        <span className={styles.lampCord} />
        <span className={styles.lampShade} />
        <span className={styles.lampCone} />
      </div>

      <div className={styles.glow} aria-hidden="true" />

      <div className={styles.top}>
        <span className={styles.sceneLabel}>{sceneLabel}</span>
        <span className={styles.hint}>{hint}</span>
      </div>

      <div className={styles.seats}>
        {isDecorative
          ? DECORATIVE_SEATS.map((name, index) => (
              <div className={styles.seat} key={name} data-seat={index + 1}>
                <img
                  className={styles.dog}
                  src={KANSHAN_IMAGES[name]}
                  alt=""
                  width={200}
                  height={200}
                  loading="lazy"
                  decoding="async"
                />
              </div>
            ))
          : seats.map((role, index) => {
              const selected = role.id === selectedId
              const interactive = typeof onSelect === 'function'

              const content = (
                <>
                  <span className={styles.bubble} data-tone={role.tone}>
                    <span className={styles.stance} data-tone={role.tone}>
                      {role.label}
                    </span>
                    <span className={styles.bubbleText}>{role.bubble}</span>
                  </span>
                  <img
                    className={styles.dog}
                    src={KANSHAN_IMAGES[STAGE_SEATS[index] ?? 'idle']}
                    alt=""
                    width={200}
                    height={200}
                    loading="lazy"
                    decoding="async"
                  />
                </>
              )

              return interactive ? (
                <button
                  className={styles.seat}
                  key={role.id}
                  type="button"
                  data-seat={index + 1}
                  data-active={selected ? 'true' : undefined}
                  aria-pressed={selected}
                  aria-label={`选择观点：${role.label}`}
                  onClick={() => onSelect(role.id)}
                >
                  {content}
                </button>
              ) : (
                <div className={styles.seat} key={role.id} data-seat={index + 1}>
                  {content}
                </div>
              )
            })}
      </div>

      <div className={styles.table} aria-hidden="true">
        <span className={styles.tableRim} />
        <span className={styles.tableMark}>
          交锋 <i>/</i> 让不同的想法坐在一起
        </span>
      </div>

      <div className={styles.foot}>
        <span className={styles.footHint}>
          <i aria-hidden="true" /> {hint}
        </span>
        {footnote ? <span className={styles.footNote}>{footnote}</span> : null}
      </div>
    </section>
  )
}

/** 装饰态固定坐三只，和原型保持一致。 */
const DECORATIVE_SEATS = ['idle', 'work', 'hello'] as const
