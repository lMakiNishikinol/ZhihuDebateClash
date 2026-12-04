import { ExternalLink } from 'lucide-react'
import type { QuestionRecommendation, RecommendationMode } from '@/api/roundtable/types'
import styles from './RecommendationList.module.css'

interface RecommendationListProps {
  items: readonly QuestionRecommendation[]
  /** 后端推荐模式。`undefined` 表示这次没有拿到后端结果。 */
  mode?: RecommendationMode
  /** 是否正在加载后端推荐。 */
  isLoading: boolean
  /** 是否用了本地备用议题。 */
  isFallback: boolean
  onPick: (title: string) => void
}

/** 后端推荐模式的中文说明，用于告诉用户这批议题是从哪来的。 */
const MODE_LABELS: Record<RecommendationMode, string> = {
  personalized: '按你的收藏重排',
  hot: '知乎热榜',
  cached_hot: '知乎热榜（缓存）',
  static: '后端备用议题',
}

/**
 * 推荐议题列表。
 *
 * 约定（见 `docs/前端组件数据契约.md` 第 6 节）：
 * - 无论 `personalized` 是否为 true，只要有 `items` 就渲染；
 * - 主操作是「用这个问题开始分析」；`url` 只做次要的「看原问题」，缺失时隐藏；
 * - `summary`、`thumbnailUrl` 都允许缺失，布局不能因此塌掉。
 */
export function RecommendationList({
  items,
  mode,
  isLoading,
  isFallback,
  onPick,
}: RecommendationListProps) {
  const sourceLabel = isFallback ? '本地备用议题 · 非实时' : mode ? MODE_LABELS[mode] : undefined

  return (
    <section className={styles.section} aria-label="推荐议题" aria-busy={isLoading}>
      <div className={styles.heading}>
        <h2 className={styles.title}>推荐议题</h2>
        <span className={styles.source}>{isLoading ? '正在获取推荐…' : sourceLabel}</span>
      </div>

      {isLoading ? (
        <ul className={styles.list}>
          {[0, 1, 2, 3].map((index) => (
            <li className={styles.skeleton} key={index} aria-hidden="true" />
          ))}
        </ul>
      ) : items.length === 0 ? (
        <p className={styles.empty}>暂无推荐，直接输入你关心的问题也可以开始。</p>
      ) : (
        <ul className={styles.list}>
          {items.map((item, index) => (
            <li className={styles.item} key={`${item.title}-${index}`}>
              <button className={styles.pick} type="button" onClick={() => onPick(item.title)}>
                <span className={styles.number}>{String(index + 1).padStart(2, '0')}</span>
                <span className={styles.text}>
                  <strong className={styles.itemTitle}>{item.title}</strong>
                  {item.summary ? <span className={styles.summary}>{item.summary}</span> : null}
                  <span className={styles.reason}>{item.reason}</span>
                </span>
              </button>

              {item.url ? (
                <a
                  className={styles.origin}
                  href={item.url}
                  target="_blank"
                  rel="noreferrer noopener"
                >
                  <ExternalLink aria-hidden="true" />
                  <span>看原问题</span>
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
