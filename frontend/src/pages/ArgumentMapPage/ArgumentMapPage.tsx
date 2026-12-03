import { useEffect } from 'react'
import { ArrowLeft } from 'lucide-react'
import { NavLink, useParams } from 'react-router'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { RequestState } from '@/components/RequestState/RequestState'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { describeEdgeRelation, describeVerification } from '@/utils/dataOrigin'
import styles from './ArgumentMapPage.module.css'

/**
 * 观点关系图页骨架。
 *
 * 只用列表呈现节点与边，不画图；关系可信状态必须显式展示：
 * `verified` 表示有来源支撑，`inferred` 表示推断，不得伪装成事实。
 */
export function ArgumentMapPage() {
  const { topicId } = useParams<{ topicId: string }>()

  const discussion = useTopicStore((state) => state.discussion)
  const discussionStatus = useTopicStore((state) => state.discussionStatus)
  const discussionError = useTopicStore((state) => state.discussionError)
  const loadDiscussion = useTopicStore((state) => state.loadDiscussion)

  useEffect(() => {
    if (!topicId) return
    void loadDiscussion(topicId)
  }, [topicId, loadDiscussion])

  const labelOf = (perspectiveId: string): string =>
    discussion?.perspectives.find((perspective) => perspective.id === perspectiveId)?.label ??
    perspectiveId

  // `edges` 是前端提案字段，遵循契约的后端不会返回，缺失时按「没有关系」处理。
  const edges = discussion?.edges ?? []

  return (
    <section className={styles.page}>
      <NavLink className={styles.backLink} to={topicId ? `/topic/${topicId}` : '/'}>
        <ArrowLeft aria-hidden="true" />
        返回圆桌讨论
      </NavLink>

      <RequestState
        status={discussionStatus}
        errorCode={discussionError}
        loadingMessage="正在读取观点关系…"
        onRetry={() => {
          if (topicId) void loadDiscussion(topicId)
        }}
      >
        {discussion ? (
          <>
            <header className={styles.header}>
              <h1 className={styles.title}>{discussion.topic.title}</h1>
              <p className={styles.intro}>
                下图以列表形式列出观点之间的支持、反驳与补充关系。只有标为「已核实」的关系才代表有来源支撑。
              </p>
              <DataSourceBadge origin={discussion.dataOrigin} notice={discussion.notice} />
            </header>

            <h2 className={styles.sectionTitle}>关系（{edges.length}）</h2>

            {edges.length === 0 ? (
              <p className={styles.hint}>
                当前议题暂未提取到观点关系。没有依据就不画边，这里是正常的空状态。
              </p>
            ) : (
              <ul className={styles.edgeList}>
                {edges.map((edge) => {
                  const verification = describeVerification(edge.verificationStatus)

                  return (
                    <li
                      key={`${edge.from}-${edge.to}-${edge.relation}`}
                      className={styles.edge}
                      data-certain={verification.certain}
                    >
                      <p className={styles.edgeNodes}>
                        <span className={styles.edgeNode}>{labelOf(edge.from)}</span>
                        <span className={styles.edgeRelation}>
                          {describeEdgeRelation(edge.relation)}
                        </span>
                        <span className={styles.edgeNode}>{labelOf(edge.to)}</span>
                      </p>
                      <p className={styles.edgeMeta}>
                        <span
                          className={styles.verificationBadge}
                          data-certain={verification.certain}
                        >
                          {verification.label}
                        </span>
                        <span>{verification.description}</span>
                      </p>
                    </li>
                  )
                })}
              </ul>
            )}

            <p className={styles.notice}>
              说明：关系字段（`edges`）目前属于前端提案，尚未加入后端接口契约，正式联调前需要双方确认。
            </p>
          </>
        ) : null}
      </RequestState>
    </section>
  )
}
