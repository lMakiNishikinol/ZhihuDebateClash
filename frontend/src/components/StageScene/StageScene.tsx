import { memo } from 'react'
import { NavLink } from 'react-router'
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
  /** 议题的地址前缀，用于拼第 2 层链接 */
  basePath: string
  /** 当前处在第 2 层时的观点 id */
  focusId?: string
  depth: number
  onOpenArchive?: () => void
  /** 当前选中的观点 id，用于舞台上高亮 */
  activeId?: string | null
  /** 这张桌在大厅里的序号，对应原型左上角的 TABLE NN */
  tableIndex?: number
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
  basePath,
  focusId,
  onOpenArchive,
  activeId = null,
  tableIndex = 1,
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

      <span className={styles.sceneLabel} aria-hidden="true">
        灯下圆桌 / TABLE {String(tableIndex).padStart(2, '0')}
      </span>
      <span className={styles.rays} aria-hidden="true" />
      <span className={styles.dust} aria-hidden="true" />

      <div className={styles.stageHead}>
        <p className={styles.stageEyebrow}>
          这一桌正在讨论
          {mode ? <AnalysisModeBadge mode={mode} /> : null}
          {onOpenArchive ? (
            <button type="button" className={styles.inlineAction} onClick={onOpenArchive}>
              展开档案
            </button>
          ) : null}
        </p>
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
                  展开 {seat.childCount} 个子观点
                </NavLink>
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

      <div className={styles.sceneFooter} aria-hidden="true">
        <span>观点探索 / {depth}</span>
        <span>灯下圆桌</span>
      </div>
    </section>
  )
})
