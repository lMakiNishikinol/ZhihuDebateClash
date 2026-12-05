import type { AnalysisMode } from '@/api/roundtable/types'
import styles from './AnalysisModeBadge.module.css'

const MODE_TEXT: Record<AnalysisMode, { label: string; description: string }> = {
  mock: {
    label: '演示数据',
    description: '这桌使用演示数据。',
  },
  live: {
    label: '实时检索',
    description: '根据本次检索找到的资料归纳。',
  },
  fallback: {
    label: '部分来源',
    description: '本次检索只取得部分资料。',
  },
}

/**
 * 本次分析的来源标注。预制/Mock 结果必须一眼能认出来，
 * 不能让人以为是实时检索——标注文案集中在 MODE_TEXT 里。
 */
export function AnalysisModeBadge({ mode }: { mode: AnalysisMode }) {
  const { label, description } = MODE_TEXT[mode]

  return (
    <span className={styles.badge} data-mode={mode} title={description}>
      {label}
    </span>
  )
}
