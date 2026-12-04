import { Button } from '@/components/ui/Button/Button'
import type { ProgressView } from '@/utils/roundtableViewModel'
import styles from './AnalysisLoading.module.css'

interface AnalysisLoadingProps {
  /** 正在分析的问题。 */
  query: string
  /** 当前阶段文案，来自 `useTopicStageLabel` / `STAGE_LABELS`。 */
  stageLabel?: string
  /** 进度视图，来自 `toProgressView`；`analyzing` 阶段条数不再增长。 */
  progress?: ProgressView
  /** 用户主动放弃这次分析。 */
  onCancel?: () => void
}

/**
 * 分析进行中的右侧面板。
 *
 * 「已收集 N / M 条来源」只在收集来源的阶段展示，避免让用户误以为条数是完成百分比；
 * 进入 `analyzing` 阶段后改为不确定态动画。
 */
export function AnalysisLoading({ query, stageLabel, progress, onCancel }: AnalysisLoadingProps) {
  const showCount = progress?.isCollecting === true && progress.target > 0
  const ratio = showCount ? progress.ratio : 0

  return (
    <div className={styles.panel} aria-live="polite" aria-busy="true">
      <p className={styles.eyebrow}>ROUND TABLE / CONNECTING</p>

      <div className={styles.orbit} aria-hidden="true">
        <span className={styles.ring} data-ring="1" />
        <span className={styles.ring} data-ring="2" />
        <span className={styles.dot} data-dot="1" />
        <span className={styles.dot} data-dot="2" />
        <span className={styles.core} />
      </div>

      <h1 className={styles.title}>
        正在把这个问题
        <br />
        <em>放上圆桌。</em>
      </h1>

      <p className={styles.stage}>{stageLabel ?? '正在准备圆桌'}</p>

      <blockquote className={styles.query}>{query}</blockquote>

      <div
        className={styles.track}
        data-indeterminate={showCount ? undefined : 'true'}
        aria-hidden="true"
      >
        <span className={styles.bar} style={showCount ? { width: `${ratio * 100}%` } : undefined} />
      </div>

      <p className={styles.meta}>
        {showCount
          ? `已收集 ${progress.collected} / 目标 ${progress.target} 条来源`
          : '来源收集完成后开始整理观点'}
      </p>
      <p className={styles.note}>来源收集数量不代表分析完成百分比，分析完成后会自动进入圆桌。</p>

      {onCancel ? (
        <Button variant="ghost" size="sm" onClick={onCancel}>
          停止这次分析
        </Button>
      ) : null}
    </div>
  )
}
