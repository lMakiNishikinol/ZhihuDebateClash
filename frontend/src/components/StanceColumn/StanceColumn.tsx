import { Button } from '@/components/ui/Button/Button'
import styles from './StanceColumn.module.css'

/** 一条理由在列表里的展示数据。 */
export interface ReasonItem {
  id: string
  text: string
  /** 可解析来源的条数，原型写作「来源 N」 */
  sourceCount: number
  /** 0–1 的依据充分度；没有就不展示 */
  confidence?: number
}

interface StanceColumnProps {
  /** 立场短名，原型写作「应该考研（正方）」 */
  title: string
  tone: 'pro' | 'con' | 'neutral'
  reasons: ReasonItem[]
  selectedReasonId?: string | null
  onSelectReason: (reasonId: string) => void
  /** 打开该理由的来源与论据 */
  onOpenSources?: (reasonId: string) => void
}

/**
 * 一个立场的理由栏。
 *
 * 结构与原型一致：带底色的表头 + 可滚动的理由列表 + 底部虚线「补充一条理由」。
 * 原型里的「评分」在这里换成依据充分度，避免把 AI 的把握程度说成给理由打分。
 */
export function StanceColumn({
  title,
  tone,
  reasons,
  selectedReasonId = null,
  onSelectReason,
  onOpenSources,
}: StanceColumnProps) {
  return (
    <section className={styles.column} data-stance={tone}>
      <header className={styles.header}>
        <strong className={styles.title}>{title}</strong>
        <span className={styles.count}>支持它的理由 · {reasons.length}</span>
      </header>

      <div className={styles.body}>
        {reasons.length === 0 ? (
          <p className={styles.empty}>这个立场暂时没有拆出理由。</p>
        ) : (
          reasons.map((reason) => (
            <div
              className={styles.card}
              key={reason.id}
              data-active={reason.id === selectedReasonId || undefined}
            >
              <Button
                variant="ghost"
                type="button"
                className={styles.pick}
                onClick={() => onSelectReason(reason.id)}
                aria-pressed={reason.id === selectedReasonId}
              >
                <span className={styles.badge}>AI 提取</span>
                <span className={styles.text}>{reason.text}</span>
                <span className={styles.arrow} aria-hidden="true">
                  ›
                </span>
              </Button>
              <div className={styles.meta}>
                {onOpenSources ? (
                  <Button
                    variant="ghost"
                    type="button"
                    className={styles.mini}
                    onClick={() => onOpenSources(reason.id)}
                  >
                    来源 {reason.sourceCount}
                  </Button>
                ) : (
                  <span className={styles.miniText}>来源 {reason.sourceCount}</span>
                )}
                {reason.confidence === undefined ? null : (
                  <span
                    className={styles.miniText}
                    title="AI 对该理由被来源支持的把握程度，不是正确率，也不是给理由打分"
                  >
                    依据充分度 {Math.round(reason.confidence * 100)}%
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className={styles.footer}>
        <span className={styles.addHint}>理由来自 AI 对知乎回答的归纳，不是答主原话</span>
      </div>
    </section>
  )
}
