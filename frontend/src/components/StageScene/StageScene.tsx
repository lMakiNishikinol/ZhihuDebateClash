import { memo } from 'react'
import { NavLink } from 'react-router'
import { KANSHAN_GIFS } from '@/constants/app'
import { evidenceOf } from '@/components/Compass/evidence'
import styles from '@/pages/RoomPage/RoomPage.module.css'

export interface StageSeat {
  id: string
  label: string
  bubble: string
  sourceCount: number
  childCount: number
}

interface StageSceneProps {
  /** 指针视差的挂载点，由 `usePointerParallax` 提供 */
  containerRef: React.RefObject<HTMLDivElement | null>
  query: string
  seats: StageSeat[]
  /** 议题的地址前缀，用于拼第 2 层链接 */
  basePath: string
  /** 当前处在第 2 层时的观点 id */
  focusId?: string
  depth: number
  onOpenArchive?: () => void
}

/**
 * 舞台。
 *
 * 三层纵深 + 丁达尔光束：光束层用 `repeating-conic-gradient` 切出条带、
 * 径向遮罩收边、`mix-blend-mode: screen` 叠加，再用超长投影做出体积感——
 * 纯 CSS 就能拿到类似体积光的效果，不需要 WebGL。
 * 指针视差只写 `--px/--py` 两个变量，位移量全在样式里。
 */
export const StageScene = memo(function StageScene({
  containerRef,
  query,
  seats,
  basePath,
  focusId,
  depth,
  onOpenArchive,
}: StageSceneProps) {
  return (
    <section className={styles.stage} aria-labelledby="stage-title" ref={containerRef}>
      <span className={styles.lamp} aria-hidden="true">
        <i className={styles.lampCord} />
        <i className={styles.lampShade} />
        <i className={styles.lampBulb} />
        <i className={styles.lampCone} />
      </span>

      {/* 丁达尔：条带光束 + 悬浮尘埃 */}
      <span className={styles.rays} aria-hidden="true" />
      <span className={styles.dust} aria-hidden="true" />
      <span className={styles.vignette} aria-hidden="true" />

      <p className={styles.stageEyebrow}>
        这一桌正在讨论 · 第 {depth} 层
        {onOpenArchive ? (
          <button type="button" className={styles.inlineAction} onClick={onOpenArchive}>
            展开档案
          </button>
        ) : null}
      </p>
      <h1 className={styles.stageTitle} id="stage-title">
        {query}
      </h1>
      <p className={styles.stageHint}>点击看山了解观点；有子观点时可以展开继续向下探索。</p>

      <ul className={styles.seats} data-count={Math.min(seats.length, 6)}>
        {seats.slice(0, 6).map((seat, index) => (
          <li className={styles.seat} key={seat.id}>
            <p className={styles.bubble} data-evidence={evidenceOf(seat.sourceCount)}>
              <span className={styles.bubbleTag}>
                {focusId ? '这个观点下的说法' : '这一桌的主观点'}
              </span>
              {seat.bubble}
            </p>
            <NavLink
              className={styles.dog}
              to={focusId ? `${basePath}/${focusId}` : `${basePath}/${seat.id}`}
              aria-label={`选择观点：${seat.label}`}
            >
              <img
                className={styles.dogImg}
                src={KANSHAN_GIFS[index % KANSHAN_GIFS.length]}
                alt=""
                width={200}
                height={200}
                loading="lazy"
                decoding="async"
              />
              <span className={styles.dogName}>{seat.label}</span>
            </NavLink>
            {seat.childCount > 0 ? (
              <NavLink className={styles.expand} to={`${basePath}/${seat.id}`}>
                展开 {seat.childCount} 个子观点 ↓
              </NavLink>
            ) : null}
          </li>
        ))}
      </ul>

      {seats.length === 0 ? (
        <p className={styles.note}>这次没有整理出观点，可以返回大厅换一个议题。</p>
      ) : null}

      <span className={styles.table} aria-hidden="true" />
      <span className={styles.floor} aria-hidden="true" />
      <p className={styles.floorLine}>把不同的想法，放在同一张桌上。</p>
    </section>
  )
})
