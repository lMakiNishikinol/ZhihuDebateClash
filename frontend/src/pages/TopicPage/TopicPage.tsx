import { useEffect } from 'react'
import { ArrowRight } from 'lucide-react'
import { NavLink } from 'react-router'
import { DataSourceBadge } from '@/components/DataSourceBadge/DataSourceBadge'
import { RequestState } from '@/components/RequestState/RequestState'
import { useTopicStore } from '@/stores/topic/useTopicStore'
import styles from './TopicPage.module.css'

/** 只有预制数据才需要「链接为占位地址」这类说明，实时数据不能套用。 */
const PRESET_NOTICE = '以下为预制议题，观点与来源均为演示内容，链接为占位地址。'

/**
 * 议题入口页骨架。
 *
 * 当前只实现「议题列表 + 进入讨论」这条链路；
 * 关键词搜索与问题链接输入按契约草案待后端冻结后再接，见 README「接口契约映射」。
 */
export function TopicPage() {
  const presets = useTopicStore((state) => state.presets)
  const presetsOrigin = useTopicStore((state) => state.presetsOrigin)
  const presetsStatus = useTopicStore((state) => state.presetsStatus)
  const presetsError = useTopicStore((state) => state.presetsError)
  const loadPresets = useTopicStore((state) => state.loadPresets)

  useEffect(() => {
    if (presetsStatus === 'idle') void loadPresets()
  }, [presetsStatus, loadPresets])

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <p className={styles.eyebrow}>议题入口</p>
        <h1 className={styles.title}>选一个议题，看同一件事的不同解读</h1>
        <p className={styles.intro}>
          选择一个议题进入圆桌，可以逐条切换观点、回到它的来源，再查看观点之间的关系。
        </p>
      </header>

      <DataSourceBadge
        origin={presetsOrigin}
        notice={presetsOrigin === 'preset' ? PRESET_NOTICE : null}
      />

      <RequestState
        status={presetsStatus}
        errorCode={presetsError}
        isEmpty={presets.length === 0}
        loadingMessage="正在加载议题列表…"
        emptyTitle="没有可用的议题"
        emptyDescription="后端未返回任何议题，可稍后重试。"
        onRetry={() => {
          void loadPresets()
        }}
      >
        <ul className={styles.list}>
          {presets.map((topic) =>
            topic.type === 'question' ? (
              <li key={topic.id}>
                <NavLink className={styles.card} to={`/topic/${topic.id}`}>
                  <span className={styles.cardTitle}>{topic.title}</span>
                  <span className={styles.cardMeta}>问题</span>
                  <ArrowRight className={styles.cardArrow} aria-hidden="true" />
                </NavLink>
              </li>
            ) : (
              // 文章不能直接用于问题回答接口，因此不提供进入讨论的入口。
              <li key={topic.id}>
                <div className={styles.card} data-disabled="true">
                  <span className={styles.cardTitle}>{topic.title}</span>
                  <span className={styles.cardMeta}>文章（仅展示，不进入讨论）</span>
                </div>
              </li>
            ),
          )}
        </ul>
      </RequestState>
    </section>
  )
}
