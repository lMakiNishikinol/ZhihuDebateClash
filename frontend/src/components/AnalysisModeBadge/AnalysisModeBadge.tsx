import type { AnalysisMode } from '@/api/roundtable/types'
import styles from './AnalysisModeBadge.module.css'

const MODE_TEXT: Record<AnalysisMode, { label: string; description: string }> = {
  mock: {
    label: 'Mock 示例数据',
    description: '本次分析由后端 Mock 生成，只用于演示流程，不代表对这个问题做过实时检索。',
  },
  live: {
    label: '实时分析',
    description: '本次分析来自实时检索，观点由 AI 归纳，判断请以来源原文为准。',
  },
  fallback: {
    label: '降级分析',
    description: '本次检索不完整，观点可能只覆盖部分来源，判断请以来源原文为准。',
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
