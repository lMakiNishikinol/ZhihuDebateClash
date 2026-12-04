import { Button } from '@/components/ui/Button/Button'
import { getZhihuLoginUrl } from '@/api/auth'
import { toErrorCopy } from '@/utils/topicPageState'
import type { ApiError } from '@/api/errors'
import styles from './AnalysisError.module.css'

interface AnalysisErrorProps {
  /** 失败的那次提问，方便用户改词重试。 */
  query: string
  /** 归一化错误。没有它时按「未知失败」处理。 */
  error?: ApiError
  /** 重新提交同一个问题。 */
  onRetry?: () => void
  /** 回到输入态，改一个问法。 */
  onChangeQuery?: () => void
}

/**
 * 分析失败时的右侧面板。
 *
 * 文案来自 `toErrorCopy`：确定性错误（未配置凭证、需要登录）不给「重试」，
 * 只给对应的下一步，避免用户反复点一个不会成功的按钮。
 * 后端 `error.message` 会作为补充说明展示，`error.details` 不展示。
 */
export function AnalysisError({ query, error, onRetry, onChangeQuery }: AnalysisErrorProps) {
  const copy = toErrorCopy(error)
  const showRetry = copy.action === 'retry' && typeof onRetry === 'function'
  const showLogin = copy.action === 'login'

  return (
    <div className={styles.panel} role="alert">
      <p className={styles.eyebrow}>ROUND TABLE / RETRY</p>

      <div className={styles.mark} aria-hidden="true">
        <span>!</span>
      </div>

      <h1 className={styles.title}>
        这次没能把问题
        <br />
        <em>放上圆桌。</em>
      </h1>

      <p className={styles.reason}>
        <strong>{copy.title}</strong>
        {copy.hint ? <span>{copy.hint}</span> : null}
        {error?.message && error.message !== copy.title ? (
          <span className={styles.serverMessage}>服务端说明：{error.message}</span>
        ) : null}
      </p>

      <blockquote className={styles.query}>{query}</blockquote>

      <div className={styles.actions}>
        {showRetry ? (
          <Button onClick={onRetry}>
            <span>重新提交</span>
          </Button>
        ) : null}
        {showLogin ? (
          <Button asChild>
            <a href={getZhihuLoginUrl()}>重新登录</a>
          </Button>
        ) : null}
        {onChangeQuery ? (
          <Button variant="outline" onClick={onChangeQuery}>
            换个问法
          </Button>
        ) : null}
      </div>

      {copy.action === 'wait' ? (
        <p className={styles.note}>当前不建议立刻重试，稍等一会儿再提交会更稳。</p>
      ) : null}
    </div>
  )
}
