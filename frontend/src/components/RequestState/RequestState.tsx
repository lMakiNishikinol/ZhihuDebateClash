import type { ReactNode } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/Button/Button'
import { describeApiError } from '@/utils/apiErrorMessages'
import type { ApiErrorCode } from '@/types/api'
import type { RequestStatus } from '@/types/request'
import styles from './RequestState.module.css'

interface RequestStateProps {
  status: RequestStatus
  /** 请求失败时的错误码；`status` 不是 `error` 时忽略。 */
  errorCode?: ApiErrorCode | null
  /** 请求成功但没有内容。 */
  isEmpty?: boolean
  loadingMessage?: string
  emptyTitle?: string
  emptyDescription?: string
  onRetry?: () => void
  children: ReactNode
}

/**
 * 请求状态容器：加载、空、错误与内容四种表现。
 *
 * 统一在这里处理，页面就不会出现「失败时白屏」或「把内部报错直接写在页面上」。
 * 错误文案来自 `@/utils/apiErrorMessages`，只有 `retryable` 的错误才给重试入口。
 */
export function RequestState({
  status,
  errorCode,
  isEmpty = false,
  loadingMessage = '正在加载…',
  emptyTitle = '暂时没有内容',
  emptyDescription = '可以先返回议题入口，换一个议题再看看。',
  onRetry,
  children,
}: RequestStateProps) {
  if (status === 'idle' || status === 'loading') {
    return (
      <div className={styles.placeholder} role="status" aria-live="polite">
        <span className={styles.spinner} aria-hidden="true" />
        <p className={styles.placeholderText}>{loadingMessage}</p>
      </div>
    )
  }

  if (status === 'error') {
    const descriptor = describeApiError(errorCode)

    return (
      <div className={styles.errorBox} role="alert">
        <h2 className={styles.errorTitle}>{descriptor.title}</h2>
        <p className={styles.errorDescription}>{descriptor.description}</p>
        {descriptor.retryable && onRetry ? (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            重试
          </Button>
        ) : null}
      </div>
    )
  }

  if (isEmpty) {
    return (
      <div className={styles.placeholder} role="status">
        <h2 className={styles.errorTitle}>{emptyTitle}</h2>
        <p className={styles.errorDescription}>{emptyDescription}</p>
      </div>
    )
  }

  return <>{children}</>
}
