import { useEffect, useRef, useState } from 'react'
import { TopicWorkspace } from '@/components/TopicWorkspace/TopicWorkspace'
import { useTopicAnalysis, useTopicStageLabel, useTopicStore } from '@/stores/topic/useTopicStore'
import { toPageState } from '@/utils/topicPageState'
import { toProgressView, toRoundtableView } from '@/utils/roundtableViewModel'
import styles from './HomePage.module.css'

/** 首屏推荐一次取几条，与后端 `limit` 的 1–12 区间一致。 */
const RECOMMENDATION_COUNT = 4

/**
 * 首页：议题入口 + 圆桌。
 *
 * 五个界面态共用一个工作区（见 `TopicWorkspace`）：
 * entry（提问）→ loading（阶段进度）→ overview（观点总览）→ focus（观点详情）→ error（失败）。
 * `focus` 是页面内的选择态，由 `selectedViewpointId` 表达，不由数据推导。
 */
export function HomePage() {
  const query = useTopicStore((state) => state.query)
  const status = useTopicStore((state) => state.status)
  const progress = useTopicStore((state) => state.progress)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)
  const recommendations = useTopicStore((state) => state.recommendations)
  const isLoadingRecommendations = useTopicStore((state) => state.isLoadingRecommendations)
  const setQuery = useTopicStore((state) => state.setQuery)
  const loadRecommendations = useTopicStore((state) => state.loadRecommendations)

  const stageLabel = useTopicStageLabel()
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  const [selectedViewpointId, setSelectedViewpointId] = useState<string | null>(null)

  // 推荐区只拉一次；失败后不自动重试，避免请求循环。
  const requestedRecommendations = useRef(false)
  useEffect(() => {
    if (requestedRecommendations.current) return
    if (recommendations || isLoadingRecommendations) return
    requestedRecommendations.current = true
    void loadRecommendations(RECOMMENDATION_COUNT)
  }, [recommendations, isLoadingRecommendations, loadRecommendations])

  const page = toPageState({
    status,
    hasResult: Boolean(result),
    error,
    isLoadingRecommendations,
  })
  const view = result ? toRoundtableView(result) : undefined
  const progressView = toProgressView(progress)

  // 结果换了以后旧的选中项自然失效，不需要用 effect 清状态。
  const viewpoints = view?.viewpoints ?? []
  const activeViewpointId = viewpoints.some((item) => item.id === selectedViewpointId)
    ? selectedViewpointId
    : null

  const submit = () => {
    submitQuery(query)
    setSelectedViewpointId(null)
  }

  const pickRecommendation = (title: string) => {
    setQuery(title)
    setSelectedViewpointId(null)
    submitQuery(title)
  }

  const backToEntry = () => {
    cancelAnalysis()
    setSelectedViewpointId(null)
  }

  return (
    <section className={styles.page}>
      <TopicWorkspace
        mode={page.mode}
        query={query}
        error={error}
        stageLabel={stageLabel}
        progress={progressView}
        result={view}
        selectedViewpointId={activeViewpointId}
        onSelectViewpoint={setSelectedViewpointId}
        isBusy={page.isBusy}
        onQueryChange={setQuery}
        onSubmit={submit}
        onPickRecommendation={pickRecommendation}
        recommendations={recommendations}
        isRecommendationsLoading={page.isRecommendationsLoading}
        onRetry={submit}
        onChangeQuery={backToEntry}
        onCancel={backToEntry}
      />
    </section>
  )
}
