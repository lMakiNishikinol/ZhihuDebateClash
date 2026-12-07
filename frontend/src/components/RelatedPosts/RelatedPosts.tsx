import type { RelatedPostsResult } from '@/hooks/useRelatedPosts'
import { zhihuPostUrl } from '@/api/topics/relatedPostsApi'
import styles from '@/components/DiscussionNav/DiscussionNav.module.css'

/** Pure presentation: the RoomPage owns the single request regardless of AI status. */
export function RelatedPosts({ related }: { related: RelatedPostsResult }) {
  return (
    <section
      aria-label="相关帖子"
      aria-busy={related.status === 'loading'}
      className={styles.related}
    >
      {related.status === 'error' ? (
        <div role="alert" className={styles.relatedError}>
          <p>{relatedError(related)}</p>
          {related.retryable && (
            <button type="button" onClick={related.retry}>
              重试相关帖子
            </button>
          )}
        </div>
      ) : related.status === 'ready' && related.mode ? (
        <>
          <p
            role="status"
            className={styles.relatedMode}
            title={
              related.generatedAt
                ? `检索时间：${new Date(related.generatedAt).toLocaleString('zh-CN')}`
                : undefined
            }
          >
            {related.mode === 'live'
              ? '实时检索'
              : related.mode === 'mock'
                ? '演示数据'
                : '兜底数据'}
          </p>
          <div className={styles.branchList}>
            {related.posts.slice(0, 3).map((post) =>
              related.mode !== 'mock' && zhihuPostUrl(post.href, post.type) ? (
                <a
                  key={post.id}
                  href={zhihuPostUrl(post.href, post.type)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={post.title}
                >
                  <small>{post.meta}</small>
                  <b>{post.title}</b>
                  <span aria-hidden="true">↗</span>
                </a>
              ) : (
                <div key={post.id} className={styles.relatedCard}>
                  <small>{post.meta}</small>
                  <b>{post.title}</b>
                </div>
              ),
            )}
          </div>
        </>
      ) : null}
    </section>
  )
}

/**
 * 相关帖子位空着时的无字装饰。
 *
 * 图形改自 tabler/icons（MIT）的 orbit：一条闭合轨道、同心圆与中心点，呼应罗盘与圆桌。
 * 原图轨道开了一道口子，放大后像断线，这里补成完整椭圆并撑满栏宽，静止不承载任何信息。
 * https://github.com/tabler/tabler-icons/blob/main/icons/outline/orbit.svg
 */
export function RoomOrnament() {
  return (
    <div className={styles.ornament} aria-hidden="true" data-testid="room-ornament">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={0.35}>
        <g className={styles.ornamentTurn}>
          <ellipse cx="12" cy="12" rx="11.2" ry="7.2" />
          <circle cx="12" cy="12" r="4.6" />
          <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
        </g>
      </svg>
    </div>
  )
}

function relatedError(state: RelatedPostsResult): string {
  if (state.errorStatus === 400 || state.errorCode === 'INVALID_REQUEST')
    return '相关帖子加载失败：议题参数无效，请修改问题。'
  if (state.errorStatus === 403)
    return '相关帖子加载失败：知乎拒绝访问该内容，请联系后端确认访问权限。'
  if (state.errorStatus === 401 || state.errorCode === 'ZHIHU_AUTH_FAILED')
    return '相关帖子加载失败：知乎内容授权异常，请联系后端确认。'
  if (state.errorStatus === 429 || state.errorCode === 'ZHIHU_RATE_LIMITED')
    return '相关帖子加载失败：知乎请求过于频繁，请稍后重试。'
  if (state.errorCode === 'REQUEST_TIMEOUT') return '相关帖子加载失败：请求超时。'
  if (state.errorCode === 'NETWORK_ERROR') return '相关帖子加载失败：网络连接异常。'
  if (state.errorCode === 'MALFORMED_RESPONSE') return '相关帖子加载失败：返回的数据格式无效。'
  return '相关帖子加载失败：服务暂时不可用。'
}

/** The same drawer shell, without an empty compass while analysis is pending or failed. */
export function RelatedPostsPanel({
  related,
  className,
  onClose,
}: {
  related: RelatedPostsResult
  className?: string
  onClose: () => void
}) {
  return (
    <aside id="room-nav" className={`${styles.nav} ${className ?? ''}`} aria-label="相关帖子面板">
      <div className={styles.heading}>
        <span>相关帖子</span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="关闭右侧边栏">
          ×
        </button>
      </div>
      <div className={styles.scroll}>
        <RelatedPosts related={related} />
        <RoomOrnament />
      </div>
    </aside>
  )
}
