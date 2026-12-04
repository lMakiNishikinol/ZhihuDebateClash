import { ChevronRight } from 'lucide-react'
import type { ViewpointView } from '@/utils/roundtableViewModel'
import styles from './ViewpointOverview.module.css'

interface ViewpointOverviewProps {
  viewpoints: ViewpointView[]
  /** 记住上次选中的观点，返回总览时标记出来。 */
  selectedId?: string | null
  onSelect: (id: string) => void
}

/**
 * 观点总览。
 *
 * 只呈现「有哪些观点、各自有多少依据」；理由与来源留给详情页，
 * 保证用户先看清全貌再决定深入哪一个（讨论记录里的推荐交互第 1 条）。
 */
export function ViewpointOverview({
  viewpoints,
  selectedId = null,
  onSelect,
}: ViewpointOverviewProps) {
  return (
    <section className={styles.section} aria-label="在场的观点">
      <div className={styles.heading}>
        <h2 className={styles.title}>在场的观点</h2>
        <span className={styles.count}>共 {viewpoints.length} 个</span>
      </div>

      <ul className={styles.list}>
        {viewpoints.map((viewpoint, index) => (
          <li key={viewpoint.id}>
            <button
              className={styles.row}
              type="button"
              data-tone={viewpoint.tone}
              data-active={viewpoint.id === selectedId ? 'true' : undefined}
              onClick={() => onSelect(viewpoint.id)}
            >
              <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
              <span className={styles.body}>
                <span className={styles.stance}>{viewpoint.label}</span>
                <strong className={styles.headline}>{viewpoint.headline}</strong>
                <span className={styles.meta}>
                  {viewpoint.sourceCount > 0 ? `${viewpoint.sourceCount} 条依据` : '暂无可核查依据'}
                </span>
              </span>
              <ChevronRight className={styles.arrow} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <p className={styles.note}>
        以上观点由 AI 根据检索到的知乎内容归纳，不是答主原话，也不代表知乎全部观点。
      </p>
    </section>
  )
}
