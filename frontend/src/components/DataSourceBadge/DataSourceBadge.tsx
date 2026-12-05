import type { DataOrigin } from '@/types/api'
import { describeDataOrigin } from '@/utils/dataOrigin'
import styles from './DataSourceBadge.module.css'

interface DataSourceBadgeProps {
  /**
   * 数据来源。传 `null` 表示接口没有标注来源，
   * 此时展示「来源未标注」，既不当作实时数据也不当作预制数据。
   */
  origin: DataOrigin | null
  /** 数据来源说明，通常是响应里的 `notice`；没有内容时不渲染。 */
  notice?: string | null
}

/**
 * 数据来源标注。
 *
 * 预制与缓存内容必须显式标注，避免把演示归纳当成实时事实；
 * 文案集中在 `@/utils/dataOrigin`。
 */
export function DataSourceBadge({ origin, notice }: DataSourceBadgeProps) {
  const { label, description } = describeDataOrigin(origin)

  return (
    <div className={styles.container}>
      <span className={styles.badge} data-origin={origin ?? 'unknown'} title={description}>
        {label}
      </span>
      {notice ? <p className={styles.notice}>{notice}</p> : null}
    </div>
  )
}
