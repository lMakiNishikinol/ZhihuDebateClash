import type { Source } from '@/api/roundtable/types'
import styles from './SourceList.module.css'

function zhihuUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' &&
      (url.hostname === 'zhihu.com' || url.hostname.endsWith('.zhihu.com'))
      ? url.href
      : undefined
  } catch {
    return undefined
  }
}
export function SourceList({ ids, sources }: { ids: string[]; sources: Source[] }) {
  const unique = [...new Set(ids)]
  const matched = unique.flatMap((id) => {
    const source = sources.find((item) => item.id === id)
    return source ? [source] : []
  })
  if (!matched.length) return <p className={styles.empty}>暂无来源依据</p>
  return (
    <div className={styles.list}>
      {matched.length < unique.length && <p className={styles.empty}>部分引用暂无来源依据</p>}
      {matched.map((source) => {
        const url = zhihuUrl(source.url)
        return (
          <article key={source.id} className={styles.card}>
            <h5>{source.title || '未提供标题'}</h5>
            <div className={styles.meta}>
              <span>{source.author || '作者未提供'}</span>
              {source.publishedAt && (
                <time dateTime={source.publishedAt}>
                  {new Date(source.publishedAt).toLocaleDateString('zh-CN')}
                </time>
              )}
              {source.voteUpCount !== undefined && (
                <span>{source.voteUpCount.toLocaleString('zh-CN')} 赞同</span>
              )}
            </div>
            <p>{source.excerpt || '暂无内容摘要'}</p>
            {url ? (
              <a href={url} target="_blank" rel="noopener noreferrer">
                阅读知乎原文 ↗
              </a>
            ) : (
              <span className={styles.empty}>暂无可用的知乎原文链接</span>
            )}
          </article>
        )
      })}
    </div>
  )
}
