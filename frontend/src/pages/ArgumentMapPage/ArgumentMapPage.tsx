import { useEffect, useMemo, useRef } from 'react'
import { NavLink, useParams } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { RequestState } from '@/components/RequestState/RequestState'
import { asApiErrorCode } from '@/constants/api'
import { useTopicAnalysis, useTopicStore } from '@/stores/topic/useTopicStore'
import { toPageState } from '@/utils/topicPageState'
import { toRoundtableView } from '@/utils/roundtableViewModel'
import styles from './ArgumentMapPage.module.css'

/**
 * 观点关系页：`/topic/:topicId/map`。
 *
 * 后端目前**不提供观点之间的关系边**（`RoundtableView` 里没有 `edges`）。
 * 因此这里如实呈现：
 * 1. 有哪些观点节点、各自有几条依据；
 * 2. 「支持 / 反驳 / 补充」这类关系暂无数据，明确说明而不是画一张假的关系图。
 *
 * 将来后端给出关系时，只有 `verified` 才能画成实线；`inferred` 必须标为不确定。
 */
export function ArgumentMapPage() {
  const { topicId } = useParams()

  const query = useMemo(() => {
    if (!topicId) return ''
    try {
      return decodeURIComponent(topicId).trim()
    } catch {
      return topicId.trim()
    }
  }, [topicId])

  const status = useTopicStore((state) => state.status)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  // 直接打开这个地址时，若没有对应结果就用同一个问题重新分析。
  const requestedQuery = useRef<string | null>(null)
  useEffect(() => {
    if (!query) return

    const state = useTopicStore.getState()
    const alreadyShown = state.status === 'succeeded' && state.result?.topic.query === query
    const alreadyRunning = state.status === 'queued' || state.status === 'running'
    if (alreadyShown || alreadyRunning) return
    if (requestedQuery.current === query) return

    requestedQuery.current = query
    submitQuery(query)

    return () => {
      // 与圆桌页一致：只清在途任务，保留已有结果，重新挂载才能再次提交。
      requestedQuery.current = null
      const latest = useTopicStore.getState()
      if (latest.status === 'queued' || latest.status === 'running') {
        cancelAnalysis()
      }
    }
  }, [query, submitQuery, cancelAnalysis])

  const page = toPageState({
    status,
    hasResult: Boolean(result),
    error,
    isLoadingRecommendations: false,
  })
  const view = result ? toRoundtableView(result) : undefined

  if (!query) {
    return (
      <section className={styles.page}>
        <h1 className={styles.title}>这个地址里没有议题</h1>
        <p className={styles.lead}>观点关系页的议题写在地址里，回到议题入口重新提问。</p>
        <Button asChild>
          <NavLink to="/">回到议题入口</NavLink>
        </Button>
      </section>
    )
  }

  return (
    <section className={styles.page}>
      <nav className={styles.crumbs} aria-label="面包屑">
        <NavLink className={styles.crumbLink} to="/">
          议题入口
        </NavLink>
        <span className={styles.crumbSep} aria-hidden="true">
          /
        </span>
        <NavLink className={styles.crumbLink} to={`/topic/${encodeURIComponent(query)}`}>
          圆桌讨论
        </NavLink>
        <span className={styles.crumbSep} aria-hidden="true">
          /
        </span>
        <span className={styles.crumbCurrent} aria-current="page">
          观点关系
        </span>
      </nav>

      <header className={styles.header}>
        <h1 className={styles.title}>观点关系</h1>
        <p className={styles.lead}>{query}</p>
      </header>

      <RequestState
        status={page.mode === 'error' ? 'error' : page.mode === 'overview' ? 'ready' : 'loading'}
        errorCode={asApiErrorCode(error?.code)}
        isEmpty={page.mode === 'overview' && (view?.viewpoints.length ?? 0) === 0}
        loadingMessage="正在整理观点，稍后可以查看关系…"
        emptyTitle="这次没有整理出观点"
        emptyDescription="换个问法重新提问，可能会拿到更完整的观点与依据。"
        onRetry={() => {
          submitQuery(query)
        }}
      >
        {view ? (
          <>
            <section className={styles.notice} aria-label="关系数据说明">
              <h2 className={styles.noticeTitle}>当前没有已验证的观点关系</h2>
              <p className={styles.noticeText}>
                后端目前只返回观点、子观点与依据，不返回它们之间的支持、反驳或补充关系。
                交锋不会凭空画线，因此这里先列出观点节点；拿到带来源验证的关系后才会出现连线。
              </p>
            </section>

            <h2 className={styles.sectionTitle}>观点节点（{view.viewpoints.length}）</h2>
            <ul className={styles.nodes}>
              {view.viewpoints.map((viewpoint) => (
                <li className={styles.node} key={viewpoint.id} data-tone={viewpoint.tone}>
                  <div className={styles.nodeHead}>
                    <span className={styles.stance}>{viewpoint.label}</span>
                    <span className={styles.sourceCount}>
                      {viewpoint.sourceCount > 0
                        ? `${viewpoint.sourceCount} 条依据`
                        : '暂无可核查依据'}
                    </span>
                  </div>
                  <p className={styles.nodeText}>{viewpoint.summary}</p>

                  {viewpoint.subViewpoints.length > 0 ? (
                    <ul className={styles.subNodes}>
                      {viewpoint.subViewpoints.map((sub) => (
                        <li className={styles.subNode} key={sub.id}>
                          <span className={styles.subLabel}>{sub.label}</span>
                          <span className={styles.subText}>{sub.summary}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <NavLink className={styles.nodeLink} to={`/topic/${encodeURIComponent(query)}`}>
                    回到圆桌看这个观点的依据
                  </NavLink>
                </li>
              ))}
            </ul>

            <p className={styles.footnote}>
              子观点是从大观点里拆出来的层级，不属于「关系」；它们同样由 AI 归纳，不是答主原话。
            </p>
          </>
        ) : null}
      </RequestState>
    </section>
  )
}
