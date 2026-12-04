import { ExternalLink } from 'lucide-react'
import type { SourceRef } from '@/utils/roundtableViewModel'
import styles from './SourceList.module.css'

interface SourceListProps {
  sources: SourceRef[]
  /** 没有可解析来源时的说明。 */
  emptyHint?: string
  /** 列表标题，例如「依据」或「全部来源」。 */
  heading?: string
}

/**
 * 来源列表。
 *
 * 每条都给出可点击的知乎原文与展示域名；摘要是归纳内容，
 * 因此标题明确写「归为依据」，不冒充作者原话。
 */
export function SourceList({
  sources,
  emptyHint = '这条归还没有可核查的来源。',
  heading,
}: SourceListProps) {
  return (
    <div className={styles.wrapper}>
      {heading ? <h3 className={styles.heading}>{heading}</h3> : null}

      {sources.length === 0 ? (
        <p className={styles.empty}>{emptyHint}</p>
      ) : (
        <ul className={styles.list}>
          {sources.map((source) => (
            <li className={styles.item} key={source.id}>
              <a
                className={styles.link}
                href={source.url}
                target="_blank"
                rel="noreferrer noopener"
              >
                <span className={styles.linkText}>
                  <span className={styles.sourceTitle}>{source.title}</span>
                  <span className={styles.sourceMeta}>
                    {source.author ? `${source.author} · ` : ''}
                    {source.host}
                  </span>
                </span>
                <ExternalLink className={styles.linkIcon} aria-hidden="true" />
                <span className={styles.srOnly}>在新标签页打开原文</span>
              </a>
              <p className={styles.excerpt}>{source.excerpt}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
