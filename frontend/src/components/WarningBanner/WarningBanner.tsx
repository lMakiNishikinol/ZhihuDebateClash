import styles from './WarningBanner.module.css'

interface WarningBannerProps {
  /** 后端 `warnings`，例如「观点由 AI 归纳，请核对原文」。为空时不渲染。 */
  warnings: string[]
}

/**
 * 归因与限制声明。
 *
 * 交接文档要求 `warnings` 必须展示：第一条通常是「观点由知乎直答根据检索结果生成」，
 * 它是归因声明，不能省略，也不能折叠进 tooltip。
 */
export function WarningBanner({ warnings }: WarningBannerProps) {
  if (warnings.length === 0) return null

  return (
    <section className={styles.banner} aria-label="内容说明">
      <h2 className={styles.title}>内容说明</h2>
      <ul className={styles.list}>
        {warnings.map((warning) => (
          <li className={styles.item} key={warning}>
            {warning}
          </li>
        ))}
      </ul>
    </section>
  )
}
