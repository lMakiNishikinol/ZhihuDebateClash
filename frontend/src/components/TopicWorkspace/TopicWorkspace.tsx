import { AnalysisError } from '@/components/AnalysisError/AnalysisError'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { RecommendationList } from '@/components/RecommendationList/RecommendationList'
import { RoundtableStage } from '@/components/RoundtableStage/RoundtableStage'
import { SearchEntry } from '@/components/SearchEntry/SearchEntry'
import { SourceList } from '@/components/SourceList/SourceList'
import { ViewpointDetail } from '@/components/ViewpointDetail/ViewpointDetail'
import { ViewpointOverview } from '@/components/ViewpointOverview/ViewpointOverview'
import { WarningBanner } from '@/components/WarningBanner/WarningBanner'
import { STAGE_MAX_VIEWPOINTS } from '@/constants/app'
import { FALLBACK_RECOMMENDATIONS } from '@/constants/recommendations'
import type { ApiError } from '@/api/errors'
import type { QuestionRecommendationResponse } from '@/api/roundtable/types'
import type { DataOrigin } from '@/types/api'
import { analysisModeToOrigin } from '@/utils/dataOrigin'
import { sourceRefOf, type ProgressView, type RoundtableView } from '@/utils/roundtableViewModel'
import styles from './TopicWorkspace.module.css'

export type TopicWorkspaceMode = 'entry' | 'loading' | 'error' | 'overview'

interface TopicWorkspaceProps {
  mode: TopicWorkspaceMode
  query: string
  error?: ApiError
  /** 加载态的阶段文案。 */
  stageLabel?: string
  /** 加载态的进度视图。 */
  progress?: ProgressView
  /** 结果视图，`mode === 'overview'` 时必填。 */
  result?: RoundtableView
  /** 当前选中的观点；`null` 表示停留在总览。 */
  selectedViewpointId: string | null
  onSelectViewpoint: (id: string | null) => void
  /** 是否已有任务在跑：禁用重复提交。 */
  isBusy: boolean
  /*
   * 下面是「提问态」专属的回调与数据。只有首页会进入 entry，
   * 圆桌讨论页始终从 loading 起步，因此这些是可选的。
   * 三个回调缺任意一个时 entry 自动退化为 loading，保证始终有一个 h1。
   */
  onQueryChange?: (value: string) => void
  onSubmit?: () => void
  onPickRecommendation?: (title: string) => void
  recommendations?: QuestionRecommendationResponse
  isRecommendationsLoading?: boolean
  onRetry: () => void
  onChangeQuery: () => void
  onCancel: () => void
}

/**
 * 「圆桌 + 右侧面板」的统一工作区。
 *
 * 首页与圆桌讨论页共用这一套构图，保证两条路由看到的是同一个界面：
 * 左侧始终是 2.5D 圆桌，右侧按 `mode` 切换提问、加载、失败或结果。
 * 每个 `mode` 恰好渲染一个 `h1`。
 */
export function TopicWorkspace({
  mode,
  query,
  error,
  stageLabel,
  progress,
  result,
  selectedViewpointId,
  onSelectViewpoint,
  isBusy,
  onQueryChange,
  onSubmit,
  onPickRecommendation,
  recommendations,
  isRecommendationsLoading = false,
  onRetry,
  onChangeQuery,
  onCancel,
}: TopicWorkspaceProps) {
  // 圆桌讨论页不提供提问回调，此时 entry 退化为 loading，避免出现空面板。
  const effectiveMode: TopicWorkspaceMode =
    mode === 'entry' && !(onQueryChange && onSubmit && onPickRecommendation) ? 'loading' : mode

  const viewpoints = result?.viewpoints ?? []
  const selected = viewpoints.find((viewpoint) => viewpoint.id === selectedViewpointId)
  const roles = viewpoints.slice(0, STAGE_MAX_VIEWPOINTS).map((viewpoint) => ({
    id: viewpoint.id,
    label: viewpoint.label,
    bubble: viewpoint.headline,
    tone: viewpoint.tone,
  }))

  const hint =
    effectiveMode === 'overview'
      ? selected
        ? `正在查看 · ${selected.label}`
        : '点一只看山，选择一个观点'
      : effectiveMode === 'loading'
        ? (stageLabel ?? '正在准备圆桌')
        : effectiveMode === 'error'
          ? '圆桌没有回应'
          : '先从一个问题开始'

  const footnote =
    effectiveMode === 'overview' && viewpoints.length > STAGE_MAX_VIEWPOINTS
      ? `${viewpoints.length} 个观点 · 圆桌固定坐 ${STAGE_MAX_VIEWPOINTS} 位，其余在右侧列表`
      : undefined

  const dataOrigin: DataOrigin | null = result ? analysisModeToOrigin(result.mode) : null

  return (
    <div className={styles.workspace} data-mode={effectiveMode}>
      <div className={styles.stageColumn}>
        <RoundtableStage
          roles={effectiveMode === 'overview' ? roles : []}
          selectedId={selectedViewpointId}
          onSelect={effectiveMode === 'overview' ? onSelectViewpoint : undefined}
          hint={hint}
          footnote={footnote}
          busy={effectiveMode === 'loading'}
        />
      </div>

      <aside className={styles.panel} aria-label="圆桌分析">
        {effectiveMode === 'entry' && onQueryChange && onSubmit && onPickRecommendation ? (
          <div className={styles.entry}>
            <p className={styles.eyebrow}>ONE QUESTION, MANY PERSPECTIVES</p>
            <h1 className={styles.hero}>
              今天，想把什么问题
              <br />
              <em>放上圆桌？</em>
            </h1>
            <p className={styles.intro}>
              输入一个议题，或从推荐里挑一个。
              <br />
              交锋会把围绕它的不同观点放到同一张桌上。
            </p>

            <SearchEntry
              value={query}
              onChange={onQueryChange}
              onSubmit={onSubmit}
              isBusy={isBusy}
            />

            <RecommendationList
              items={recommendations?.items ?? FALLBACK_RECOMMENDATIONS}
              mode={recommendations?.mode}
              isLoading={isRecommendationsLoading && !recommendations}
              isFallback={!recommendations}
              onPick={onPickRecommendation}
            />
          </div>
        ) : null}

        {effectiveMode === 'loading' ? (
          <AnalysisLoading
            query={query}
            stageLabel={stageLabel}
            progress={progress}
            onCancel={onCancel}
          />
        ) : null}

        {effectiveMode === 'error' ? (
          <AnalysisError
            query={query}
            error={error}
            onRetry={onRetry}
            onChangeQuery={onChangeQuery}
          />
        ) : null}

        {effectiveMode === 'overview' && result ? (
          <div className={styles.result}>
            <div className={styles.resultHead}>
              <div className={styles.titleRow}>
                <h1 className={styles.query}>{query}</h1>
                <button className={styles.changeQuery} type="button" onClick={onChangeQuery}>
                  换个问题
                </button>
              </div>
              <DataSourceBadge
                origin={dataOrigin}
                notice={
                  result.mode === 'mock'
                    ? '后端当前为演示模式（MOCK_MODE=true），观点与来源是固定示例。'
                    : null
                }
              />
              <p className={styles.summary}>{result.summary}</p>

              {result.retrieval.isShortOfBudget ? (
                <p className={styles.retrieval}>
                  本次请求 {result.retrieval.requestedBudget} 条来源，实际拿到{' '}
                  {result.retrieval.collectedSources} 条
                  {result.retrieval.providerLimitApplied
                    ? '（知乎搜索单次最多返回约 10 条，更多内容需要展开回答）'
                    : ''}
                  。观点只基于这些来源，未覆盖知乎全部讨论。
                </p>
              ) : null}

              <WarningBanner warnings={result.warnings} />
            </div>

            {selected ? (
              <ViewpointDetail
                viewpoint={selected}
                onBack={() => {
                  onSelectViewpoint(null)
                }}
              />
            ) : (
              <ViewpointOverview
                viewpoints={viewpoints}
                selectedId={selectedViewpointId}
                onSelect={onSelectViewpoint}
              />
            )}

            <details className={styles.allSources}>
              <summary className={styles.allSourcesSummary}>
                全部来源（{result.sources.length} 条）
              </summary>
              <SourceList
                sources={result.sources.map(sourceRefOf)}
                emptyHint="本次分析没有返回任何来源。"
              />
            </details>
          </div>
        ) : null}
      </aside>
    </div>
  )
}
