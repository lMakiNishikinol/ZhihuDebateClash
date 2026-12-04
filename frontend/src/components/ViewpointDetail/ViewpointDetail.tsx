import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/Button/Button'
import { SourceList } from '@/components/SourceList/SourceList'
import type { ViewpointView } from '@/utils/roundtableViewModel'
import styles from './ViewpointDetail.module.css'

interface ViewpointDetailProps {
  viewpoint: ViewpointView
  /** 回到观点总览。 */
  onBack: () => void
}

/**
 * 单个观点的深入视图：理由、适用条件、风险与逐条依据。
 *
 * 三条展示约束（交接文档 5.4 / 5.7）：
 * - 论据引用的来源解析不到时，显示「依据待补充」，不给假链接；
 * - `confidence` 只表述为「依据充分度」，不是正确率、可信度或准确度；
 * - 归纳内容始终标注为 AI 归纳，不冒充答主原话。
 */
export function ViewpointDetail({ viewpoint, onBack }: ViewpointDetailProps) {
  const strength = describeConfidence(viewpoint.confidence)

  return (
    <div className={styles.wrapper} data-tone={viewpoint.tone}>
      <Button variant="ghost" size="sm" className={styles.back} onClick={onBack}>
        <ArrowLeft aria-hidden="true" />
        返回总览
      </Button>

      <header className={styles.header}>
        <span className={styles.stance}>{viewpoint.label}</span>
        <h2 className={styles.title}>{viewpoint.headline}</h2>
        <p className={styles.summary}>{viewpoint.summary}</p>
        <p
          className={styles.confidence}
          title="AI 对「该分类是否被当前来源支持」的把握程度，不是事实正确率"
        >
          依据充分度 · <strong>{strength.label}</strong>
          <span className={styles.confidenceNote}>
            （约 {Math.round(viewpoint.confidence * 100)}%，表示 AI
            对该分类被来源支持的把握，不是正确率）
          </span>
        </p>
      </header>

      {viewpoint.subViewpoints.length === 0 ? (
        <p className={styles.empty}>这个观点还没有拆分出子观点，暂时只能参考摘要。</p>
      ) : (
        <ul className={styles.subList}>
          {viewpoint.subViewpoints.map((sub) => (
            <li className={styles.subItem} key={sub.id} data-tone={viewpoint.tone}>
              <h3 className={styles.subTitle}>{sub.label}</h3>
              <p className={styles.subSummary}>{sub.summary}</p>

              {sub.arguments.length > 0 ? (
                <ol className={styles.arguments}>
                  {sub.arguments.map((argument, index) => (
                    <li className={styles.argument} key={`${sub.id}-arg-${index}`}>
                      <span className={styles.argumentText}>{argument.text}</span>
                      {argument.sources.length > 0 ? (
                        <SourceList sources={argument.sources} />
                      ) : (
                        <p className={styles.missing}>
                          {argument.missingSourceIds.length > 0
                            ? `依据待补充（引用了 ${argument.missingSourceIds.join('、')}，本次没有解析到对应原文）`
                            : '这条理由没有引用任何来源，不能单独当作事实。'}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : null}

              {sub.conditions.length > 0 ? (
                <div className={styles.facts}>
                  <h4 className={styles.factTitle}>适用条件</h4>
                  <ul className={styles.factList}>
                    {sub.conditions.map((condition) => (
                      <li key={condition}>{condition}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {sub.risks.length > 0 ? (
                <div className={styles.facts} data-kind="risk">
                  <h4 className={styles.factTitle}>风险提示</h4>
                  <ul className={styles.factList}>
                    {sub.risks.map((risk) => (
                      <li key={risk}>{risk}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {sub.sources.length > 0 ? (
                <SourceList sources={sub.sources} heading="子观点依据" />
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <p className={styles.note}>
        以上理由由 AI 从知乎回答摘要归纳，不是答主原话；结论请以原文链接为准。
      </p>
    </div>
  )
}

/** 把 0–1 的把握程度转成三档文字，避免展示成「正确率」。 */
function describeConfidence(value: number): { label: string } {
  if (value >= 0.8) return { label: '较高' }
  if (value >= 0.6) return { label: '一般' }
  return { label: '偏低' }
}
