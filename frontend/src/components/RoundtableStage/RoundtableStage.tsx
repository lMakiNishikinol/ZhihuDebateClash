import type { Viewpoint } from '@/api/roundtable/types'
import styles from './RoundtableStage.module.css'

export function RoundtableStage({
  views,
  selected,
  onSelect,
  loading,
}: {
  views: Viewpoint[]
  selected: string | null
  onSelect: (id: string) => void
  loading: boolean
}) {
  // Keep three seats readable; the full list and selected viewpoint are always available.
  const chosen = views.find((view) => view.id === selected)
  const visible =
    chosen && !views.slice(0, 3).some((view) => view.id === chosen.id)
      ? [...views.slice(0, 2), chosen]
      : views.slice(0, 3)
  const seats = visible.length ? visible : [null, null, null]
  return (
    <section className={styles.stage} aria-label="圆桌观点场景">
      <div className={styles.window} aria-hidden="true">
        <i />
        <b />
      </div>
      <div className={styles.lamp} aria-hidden="true" />
      <div className={styles.top}>
        <span>ROUND TABLE / EXPLORING</span>
        <span>
          {loading
            ? '正在邀请不同的想法'
            : views.length
              ? `${views.length} 个观点，在此相遇`
              : '让不同的想法坐在一起'}
        </span>
      </div>
      <div className={styles.seats}>
        {seats.map((view, i) => (
          <button
            key={view?.id ?? i}
            disabled={!view}
            aria-pressed={view ? selected === view.id : undefined}
            aria-label={view ? `选择观点：${view.label}` : '看山等待议题'}
            onClick={() => view && onSelect(view.id)}
            className={`${styles.seat} ${styles[`seat${i}`]}`}
          >
            <span className={styles.bubble}>
              <strong>
                {view?.label ?? (loading ? '正在聆听…' : ['一个问题', '多种视角', '由你判断'][i])}
              </strong>
              <span>
                {view?.summary ??
                  (loading
                    ? '寻找回答里的不同声音'
                    : ['从具体的困惑开始', '每个选择，都有理由', '带着依据，继续探索'][i])}
              </span>
            </span>
            <img
              src={`/static/images/kanshan/${loading ? 'work' : ['hello', 'idle', 'work'][i]}.gif`}
              alt="刘看山"
            />
          </button>
        ))}
      </div>
      <div className={styles.table} aria-hidden="true">
        <span>交锋 / 让不同的想法坐在一起</span>
        <i />
        <b />
      </div>
      <p className={styles.foot}>
        {views.length > 3 ? '圆桌展示部分视角 · 在观点列表中查看全部' : '点击看山，走近一个观点'}
      </p>
    </section>
  )
}
