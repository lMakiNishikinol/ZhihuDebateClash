import { memo } from 'react'
import ParticleBackground from '@/components/ParticleBackground/ParticleBackground'
import { Button } from '@/components/ui/Button/Button'
import type { AnalysisMode } from '@/api/roundtable/types'
import { AnalysisModeBadge } from '@/components/AnalysisModeBadge/AnalysisModeBadge'
import { KANSHAN_GIFS } from '@/constants/app'
import { evidenceOf } from '@/utils/evidence'
import styles from './StageScene.module.css'

/** 舞台上的一个座位：一只看山代表一个观点 */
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
  depth: number
  /** 当前选中的观点 id，用于舞台上高亮 */
  activeId?: string | null
  onSelect: (id: string) => void
  /** 议题级 AI 归纳；渲染时必须自带「AI 归纳」标注 */
  summary?: string
  /** 本次分析来源，必须一眼可辨 */
  mode?: AnalysisMode
}

/**
 * 舞台。
 *
 * 构图照原型：吊灯在上、标题居中、看山站在桌沿后方、桌子只露前景上弧。
 * 光效分三层——吊灯锥形光束、条带丁达尔、悬浮尘埃，最后压一层暗角，
 * 光斑全部用 `color-mix` 叠在 `--room-*` 变量上，不写死颜色。
 * 指针视差只写 `--px/--py`，位移量留在样式里。
 */
export const StageScene = memo(function StageScene({
  containerRef,
  query,
  seats,
  activeId = null,
  onSelect,
  depth = 1,
  summary,
  mode,
}: StageSceneProps) {
  return (
    <section className={styles.stage} aria-labelledby="stage-title" ref={containerRef}>
      <span className={styles.lamp} aria-hidden="true">
        <i className={styles.lampCord} />
        <i className={styles.lampShade} />
        <i className={styles.lampBulb} />
        <i className={styles.lampCone} />
      </span>

      <span className={styles.rays} aria-hidden="true" />
      <span className={styles.dust} aria-hidden="true" />
      <ParticleBackground />

      <div className={styles.stageHead}>
        {mode ? (
          <p className={styles.stageEyebrow}>
            <AnalysisModeBadge mode={mode} />
          </p>
        ) : null}
        <h1 className={styles.stageTitle} id="stage-title">
          {query}
        </h1>
        {summary ? (
          <p className={styles.stageSummary}>
            <span className={styles.stageSummaryTag}>AI 归纳</span>
            {summary}
          </p>
        ) : null}
      </div>

      <div className={styles.stageFloor}>
        {/* 换层时整桌重排：key 带上层级，座位按新一层重新挂载并播一次换桌动画 */}
        <ul className={styles.seats} key={depth} data-count={Math.min(seats.length, 6)}>
          {seats.slice(0, 6).map((seat, index) => (
            <li
              className={styles.seat}
              key={seat.id}
              data-active={seat.id === activeId ? 'true' : undefined}
            >
              <p className={styles.bubble} data-evidence={evidenceOf(seat.sourceCount)}>
                {/* 正文单独包一层：席位多的时候只裁这几行，下面的来源数不能跟着被裁掉 */}
                <span className={styles.bubbleText}>{seat.bubble}</span>
                <span className={styles.bubbleMeta}>
                  {seat.sourceCount > 0 ? `${seat.sourceCount} 条来源` : '暂无来源'}
                </span>
              </p>
              <Button
                type="button"
                variant="ghost"
                className={styles.dog}
                onClick={() => onSelect(seat.id)}
                aria-pressed={seat.id === activeId}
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
              </Button>
              {seat.childCount > 0 ? (
                <span className={styles.expand}>{seat.childCount} 个子观点</span>
              ) : null}
            </li>
          ))}
        </ul>

        {seats.length === 0 ? (
          <p className={styles.note}>这次没有整理出观点，可以返回大厅换一个议题。</p>
        ) : null}

        <span className={styles.table} aria-hidden="true" />
      </div>

      <span className={styles.vignette} aria-hidden="true" />

      <span className={styles.grain} aria-hidden="true" />
    </section>
  )
})
