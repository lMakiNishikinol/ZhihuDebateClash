import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, useParams } from 'react-router'
import { AnalysisLoading } from '@/components/AnalysisLoading/AnalysisLoading'
import { ArgumentMap, type MapStance } from '@/components/ArgumentMap/ArgumentMap'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { SourceList } from '@/components/SourceList/SourceList'
import { StanceColumn, type ReasonItem } from '@/components/StanceColumn/StanceColumn'
import { WarningBanner } from '@/components/WarningBanner/WarningBanner'
import { Button } from '@/components/ui/Button/Button'
import { useTopicAnalysis, useTopicStageLabel, useTopicStore } from '@/stores/topic/useTopicStore'
import { toErrorCopy, toPageState } from '@/utils/topicPageState'
import { analysisModeToOrigin } from '@/utils/dataOrigin'
import { toProgressView, toRoundtableView, type SourceRef } from '@/utils/roundtableViewModel'
import styles from './ArgumentPage.module.css'

/** 原型只有三条立场列：蓝、橙、灰。顺序固定，颜色不随内容变化。 */
const STANCE_TONES = ['pro', 'con', 'neutral'] as const
/** 每条立场最多四条理由（原型是 4/4/3）。 */
const MAX_REASONS = 4

/**
 * 论证页：`/topic/:topicId`。
 *
 * 照 PM 原型的「论证树页（地图 + 当前一步）」：
 * 返回首页 → 命题标题 → 中心命题 → 论证地图 → 选择一条理由（三列）。
 *
 * `:topicId` 是 URL 编码后的提问文本，所以这个地址可以直接分享；
 * 打开时若 Store 里没有对应结果，就用同一个问题重新发起一次异步分析。
 */
export function ArgumentPage() {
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
  const progress = useTopicStore((state) => state.progress)
  const result = useTopicStore((state) => state.result)
  const error = useTopicStore((state) => state.error)
  const stageLabel = useTopicStageLabel()
  const { submitQuery, cancelAnalysis } = useTopicAnalysis()

  const [selectedReasonId, setSelectedReasonId] = useState<string | null>(null)

  // 每个议题只自动提交一次；卸载时只取消在途任务，保留已有结果。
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
      requestedQuery.current = null
      const latest = useTopicStore.getState()
      if (latest.status === 'queued' || latest.status === 'running') cancelAnalysis()
    }
  }, [query, submitQuery, cancelAnalysis])

  const page = toPageState({
    status,
    hasResult: Boolean(result),
    error,
    isLoadingRecommendations: false,
  })
  const view = result ? toRoundtableView(result) : undefined
  const progressView = toProgressView(progress)

  const stances = useMemo(() => toStances(view), [view])
  const selectedSourceReason = findReason(stances, selectedReasonId)
  const claim = view?.summary ?? ''
  const errorCopy = toErrorCopy(error)
  // 刚进页面还没提交时按加载态渲染，避免出现一个没有 h1 的空页
  const mode = page.mode === 'entry' ? 'loading' : page.mode

  if (!query) {
    return (
      <div className={styles.page}>
        <h1 className={styles.claimTitle}>这个地址里没有问题</h1>
        <p className={styles.lead}>返回首页，输入一个争议性问题或从热榜里挑一个。</p>
        <Button asChild>
          <NavLink to="/">返回首页</NavLink>
        </Button>
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <NavLink className={styles.back} to="/">
        ‹ 返回首页
      </NavLink>

      {mode === 'loading' ? (
        <AnalysisLoading
          query={query}
          stageLabel={stageLabel}
          progress={progressView}
          onCancel={cancelAnalysis}
        />
      ) : null}

      {mode === 'error' ? (
        <section className={styles.errorBox} role="alert">
          <h1 className={styles.claimTitle}>{query}</h1>
          <p className={styles.errorTitle}>{errorCopy.title}</p>
          {errorCopy.hint ? <p className={styles.lead}>{errorCopy.hint}</p> : null}
          <p className={styles.note}>服务端说明：{error?.message ?? '没有返回更多信息'}</p>
          <div className={styles.errorActions}>
            <Button
              onClick={() => {
                submitQuery(query)
              }}
            >
              重新提交
            </Button>
            <Button asChild variant="outline">
              <NavLink to="/">换个问题</NavLink>
            </Button>
          </div>
        </section>
      ) : null}

      {mode === 'overview' && view ? (
        <>
          <div className={styles.claimBlock}>
            <h1 className={styles.claimTitle}>{query}</h1>
            <div className={styles.claimRow}>
              <span className={styles.badge}>中心命题</span>
              <span className={styles.claimText}>{claim}</span>
            </div>
            <div className={styles.metaRow}>
              <DataSourceBadge
                origin={analysisModeToOrigin(view.mode)}
                notice={
                  view.mode === 'mock'
                    ? '后端当前为演示模式（MOCK_MODE=true），立场与理由都是固定示例。'
                    : null
                }
              />
              <span className={styles.note}>
                {view.viewpoints.length} 个立场 · {view.sources.length} 条来源
              </span>
            </div>
          </div>

          <section className={styles.mapCard} aria-label="论证地图">
            <div className={styles.mapHead}>
              <h2 className={styles.mapTitle}>论证地图</h2>
              <span className={styles.note}>
                只显示图形，选中理由才显示文字 · 大圆：立场 · 小圆：理由 · 虚线空心圆：对理由的回应
              </span>
            </div>

            <ArgumentMap
              stances={stances}
              selectedReasonId={selectedReasonId}
              onSelectReason={(_stanceId, reasonId) => {
                setSelectedReasonId(reasonId)
              }}
            />

            <p className={styles.note}>
              {view.viewpoints.length > STANCE_TONES.length
                ? `本议题共 ${view.viewpoints.length} 个立场，图上只画前 ${STANCE_TONES.length} 个，其余见下方理由栏。`
                : '立场命名与配色是按归纳顺序排的，不代表预设的正反方。'}
              本次结果里没有「对理由的回应」，所以虚线空心圆没有出现。
            </p>

            {selectedSourceReason && selectedSourceReason.sources.length > 0 ? (
              <div className={styles.sources}>
                <SourceList
                  heading={`「${selectedSourceReason.text}」的来源`}
                  sources={selectedSourceReason.sources}
                />
              </div>
            ) : null}
          </section>

          <div className={styles.reasonBlock}>
            <h2 className={styles.mapTitle}>选择一条理由</h2>
            <span className={styles.note}>
              每个框是一个立场，框内是支持该立场的理由；上下滑动浏览，点击理由即在地图上选中。理由由
              AI 提取，来源可核对。
            </span>
          </div>

          <div className={styles.columns}>
            {stances.map((stance, index) => (
              <StanceColumn
                key={stance.id}
                title={stance.columnTitle}
                tone={STANCE_TONES[index] ?? 'neutral'}
                reasons={stance.reasons}
                selectedReasonId={selectedReasonId}
                onSelectReason={setSelectedReasonId}
                onOpenSources={setSelectedReasonId}
              />
            ))}
          </div>

          <WarningBanner warnings={view.warnings} />
        </>
      ) : null}
    </div>
  )
}

interface StanceView extends MapStance {
  /** 理由栏表头用的完整标题，原型写作「应该考研（正方）」 */
  columnTitle: string
  reasons: (ReasonItem & { sources: SourceRef[] })[]
}

/** 后端观点 → 原型的三条立场。多出来的立场保留在数据里，只是不上图。 */
function toStances(view: ReturnType<typeof toRoundtableView> | undefined): StanceView[] {
  if (!view) return []

  return view.viewpoints.map((viewpoint, index) => {
    const reasons = viewpoint.subViewpoints.slice(0, MAX_REASONS).map((sub) => {
      // 论据里的来源也算这条理由的依据
      const argumentSources = sub.arguments.flatMap((argument) => argument.sources)
      const merged = [...sub.sources, ...argumentSources]
      const unique = Array.from(new Map(merged.map((source) => [source.id, source])).values())

      return {
        id: sub.id,
        text: sub.summary || sub.label,
        sourceCount: unique.length,
        confidence: sub.confidence,
        sources: unique,
      }
    })

    return {
      id: viewpoint.id,
      short: shorten(viewpoint.label, 4),
      tone: STANCE_TONES[index] ?? 'neutral',
      columnTitle: viewpoint.label,
      reasons,
    }
  })
}

function findReason(stances: StanceView[], reasonId: string | null) {
  if (!reasonId) return undefined
  for (const stance of stances) {
    const hit = stance.reasons.find((reason) => reason.id === reasonId)
    if (hit) return hit
  }
  return undefined
}

/** 立场名太长时圆里放不下，截到四个字 */
function shorten(text: string, max: number): string {
  const chars = Array.from(text)
  return chars.length <= max ? text : `${chars.slice(0, max - 1).join('')}…`
}
