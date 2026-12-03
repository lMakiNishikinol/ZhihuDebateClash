import { useEffect } from 'react'
import { ArrowLeft, ExternalLink, Network } from 'lucide-react'
import { NavLink, useParams } from 'react-router'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { RequestState } from '@/components/RequestState/RequestState'
import { Button } from '@/components/ui/Button/Button'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import { describePerspectiveOrigin } from '@/utils/dataOrigin'
import styles from './RoundtablePage.module.css'

/**
 * 圆桌讨论页骨架。
 *
 * 结构：议题标题与来源标注 → 观点列表 → 选中观点详情与其来源 → 进入观点图。
 * 2.5D 圆桌场景属于后续正式页面开发，不在此骨架内实现。
 */
export function RoundtablePage() {
  const { topicId } = useParams<{ topicId: string }>()

  const discussion = useTopicStore((state) => state.discussion)
  const discussionStatus = useTopicStore((state) => state.discussionStatus)
  const discussionError = useTopicStore((state) => state.discussionError)
  const selectedPerspectiveId = useTopicStore((state) => state.selectedPerspectiveId)
  const selectedSourceId = useTopicStore((state) => state.selectedSourceId)
  const loadDiscussion = useTopicStore((state) => state.loadDiscussion)
  const selectPerspective = useTopicStore((state) => state.selectPerspective)
  const selectSource = useTopicStore((state) => state.selectSource)

  useEffect(() => {
    if (!topicId) return
    void loadDiscussion(topicId)
  }, [topicId, loadDiscussion])

  const selectedPerspective =
    discussion?.perspectives.find((perspective) => perspective.id === selectedPerspectiveId) ?? null

  const perspectiveSources = selectedPerspective
    ? (discussion?.sources ?? []).filter((source) =>
        selectedPerspective.sourceIds.includes(source.id),
      )
    : []

  return (
    <section className={styles.page}>
      <NavLink className={styles.backLink} to="/">
        <ArrowLeft aria-hidden="true" />
        返回议题入口
      </NavLink>

      <RequestState
        status={discussionStatus}
        errorCode={discussionError}
        loadingMessage="正在整理这个议题的观点…"
        onRetry={() => {
          if (topicId) void loadDiscussion(topicId)
        }}
      >
        {discussion ? (
          <>
            <header className={styles.header}>
              <h1 className={styles.title}>{discussion.topic.title}</h1>
              <DataSourceBadge origin={discussion.dataOrigin} notice={discussion.notice} />
            </header>

            <div className={styles.layout}>
              <nav className={styles.perspectiveNav} aria-label="观点列表">
                <h2 className={styles.sectionTitle}>观点（{discussion.perspectives.length}）</h2>
                {discussion.perspectives.length === 0 ? (
                  <p className={styles.hint}>当前议题没有返回可用观点。</p>
                ) : (
                  <ul className={styles.perspectiveList}>
                    {discussion.perspectives.map((perspective) => {
                      const isActive = perspective.id === selectedPerspectiveId

                      return (
                        <li key={perspective.id}>
                          <Button
                            variant={isActive ? 'secondary' : 'ghost'}
                            size="sm"
                            aria-pressed={isActive}
                            className={styles.perspectiveButton}
                            onClick={() => {
                              selectPerspective(perspective.id)
                            }}
                          >
                            {perspective.label}
                          </Button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </nav>

              <div className={styles.detailPanel}>
                {selectedPerspective ? (
                  <article aria-live="polite" className={styles.detail}>
                    <h2 className={styles.detailTitle}>{selectedPerspective.label}</h2>
                    <p className={styles.detailText}>{selectedPerspective.text}</p>
                    <p className={styles.meta}>
                      归纳方式：{describePerspectiveOrigin(selectedPerspective.origin)}
                    </p>

                    {selectedPerspective.uncertainty ? (
                      <p className={styles.uncertainty}>
                        不确定说明：{selectedPerspective.uncertainty}
                      </p>
                    ) : null}

                    <h3 className={styles.sectionTitle}>观点依据</h3>
                    {perspectiveSources.length === 0 ? (
                      <p className={styles.hint}>该观点暂时没有可用来源，不应把它当作事实。</p>
                    ) : (
                      <ul className={styles.sourceList}>
                        {perspectiveSources.map((source) => (
                          <li
                            key={source.id}
                            className={styles.sourceItem}
                            data-active={source.id === selectedSourceId}
                          >
                            <Button
                              variant="link"
                              size="sm"
                              className={styles.sourceSelect}
                              onClick={() => {
                                selectSource(source.id === selectedSourceId ? null : source.id)
                              }}
                            >
                              {source.id}
                            </Button>
                            <p className={styles.sourceSummary}>{source.summary}</p>
                            <a
                              className={styles.sourceLink}
                              href={source.url}
                              target="_blank"
                              rel="noreferrer"
                            >
                              打开原文
                              <ExternalLink aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                  </article>
                ) : (
                  <p className={styles.hint}>从左侧选择一条观点查看内容与来源。</p>
                )}
              </div>
            </div>

            <div className={styles.footerActions}>
              <Button asChild variant="outline" size="lg">
                <NavLink to={`/topic/${discussion.topic.id}/map`}>
                  <Network aria-hidden="true" />
                  查看观点关系图
                </NavLink>
              </Button>
            </div>
          </>
        ) : null}
      </RequestState>
    </section>
  )
}
