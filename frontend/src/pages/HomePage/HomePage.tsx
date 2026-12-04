import { useRef, useState } from 'react'
import { NavLink } from 'react-router'
import { AnalysisResult } from '@/components/AnalysisResult/AnalysisResult'
import { RoundtableStage } from '@/components/RoundtableStage/RoundtableStage'
import type { AnalysisStage } from '@/api/roundtable/types'
import { useAnalysis } from './hooks/useAnalysis'
import { useRecommendations } from './hooks/useRecommendations'
import styles from './HomePage.module.css'

const stages: Record<AnalysisStage, string> = {
  queued: '正在准备圆桌',
  searching: '正在搜索知乎内容',
  collecting_answers: '正在收集更多回答',
  analyzing: '正在整理不同观点',
}
const recommendationModes = {
  personalized: '后端推荐',
  hot: '知乎热榜',
  cached_hot: '知乎热榜缓存',
  static: '后端备用议题',
}
export function HomePage() {
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const { state, submit, reset } = useAnalysis()
  const recommendations = useRecommendations()
  const loading = state.phase === 'loading'
  const start = (text: string) => {
    setQuery(text)
    setSelected(null)
    void submit(text)
  }
  const duplicate = loading && query.trim() === state.query
  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#topic-query">
        跳转到议题搜索
      </a>
      <header className={styles.header}>
        <NavLink
          to="/"
          className={styles.brand}
          onClick={() => {
            reset()
            setSelected(null)
          }}
          aria-label="交锋·圆桌探索首页"
        >
          交<span>锋</span>
          <small>
            ROUND TABLE
            <br />
            OF PERSPECTIVES
          </small>
        </NavLink>
        <nav className={styles.steps} aria-label="探索步骤">
          <span aria-current={state.phase === 'idle' ? 'step' : undefined}>01 提出问题</span>
          <i />
          <span aria-current={loading ? 'step' : undefined}>02 汇聚观点</span>
          <i />
          <span aria-current={state.phase === 'success' ? 'step' : undefined}>03 深入理由</span>
        </nav>
        <span className={styles.headerNote}>一个问题，不止一种答案</span>
      </header>
      <main className={styles.main}>
        <div className={styles.pageTitle}>
          <div>
            <span>ONE QUESTION, MANY PERSPECTIVES</span>
            <h1>看见不同，再找到自己的答案。</h1>
          </div>
          <small>交锋 / 圆桌探索</small>
        </div>
        <section
          className={`${styles.searchArea} ${state.phase === 'idle' ? styles.entry : ''}`}
          aria-label="搜索议题"
        >
          {state.phase === 'idle' && (
            <div className={styles.hero}>
              <span className={styles.eyebrow}>让不同的想法，坐在一起</span>
              <h2>
                今天，想把什么问题
                <br />
                <em>放上圆桌？</em>
              </h2>
              <p>
                从一个具体问题开始，听见不同的回答。
                <br />
                回到理由与依据，找到自己的判断。
              </p>
            </div>
          )}
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault()
              if (!duplicate) start(query)
            }}
          >
            <label htmlFor="topic-query">
              {state.phase === 'idle' ? '搜索议题' : '继续探索其他问题'}
              <kbd>Enter ↵</kbd>
            </label>
            <div className={styles.searchShell}>
              <span aria-hidden="true" className={styles.searchIcon}>
                ⌕
              </span>
              <input
                ref={input}
                id="topic-query"
                name="query"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                maxLength={300}
                required
                autoComplete="off"
                placeholder="例如：大学毕业后，应该考研还是工作？"
              />
              <button type="submit" disabled={!query.trim() || duplicate} aria-label="开始探索">
                {duplicate ? '探索中' : '探索 ↗'}
              </button>
            </div>
            <small>
              {loading
                ? '可输入新议题重新探索；旧任务仅停止前端等待。'
                : '基于知乎内容整理观点 · 最多 300 字 · AI 归纳请结合原文阅读'}
            </small>
          </form>
          {state.phase === 'idle' && (
            <section className={styles.recommendations} aria-label="推荐议题">
              <div className={styles.recommendationHeading}>
                <h3>推荐议题</h3>
                <span>
                  {recommendations.status === 'loading'
                    ? '正在获取推荐…'
                    : recommendations.status === 'error'
                      ? '连接失败 · 本地备用议题'
                      : recommendationModes[recommendations.mode ?? 'static']}
                </span>
              </div>
              <div
                className={styles.recommendationList}
                aria-busy={recommendations.status === 'loading'}
              >
                {recommendations.status === 'loading'
                  ? [0, 1, 2, 3].map((i) => <div key={i} className={styles.skeleton} />)
                  : recommendations.items.map((item, i) => (
                      <button
                        key={`${item.title}-${i}`}
                        type="button"
                        onClick={() => start(item.title)}
                        className={styles.recommendationCard}
                      >
                        <span>{String(i + 1).padStart(2, '0')}</span>
                        <span>
                          <strong>{item.title}</strong>
                          <small>{item.summary || item.reason}</small>
                        </span>
                        <b aria-hidden="true">↗</b>
                      </button>
                    ))}
              </div>
              {recommendations.status === 'ready' && !recommendations.items.length && (
                <p className={styles.empty}>暂无推荐，输入你关心的问题开始探索。</p>
              )}
            </section>
          )}
        </section>
        {state.phase !== 'idle' && (
          <div className={styles.workspace}>
            <div className={styles.stageWrap}>
              <RoundtableStage
                views={state.result?.viewpoints ?? []}
                selected={selected}
                onSelect={setSelected}
                loading={loading}
              />
            </div>
            <aside className={styles.panel} aria-label="圆桌分析">
              {loading && (
                <section className={styles.loading} aria-live="polite" aria-busy="true">
                  <span className={styles.eyebrow}>ROUND TABLE / CONNECTING</span>
                  <div className={styles.orbit} aria-hidden="true">
                    <span />
                  </div>
                  <h2>{state.job ? stages[state.job.progress.stage] : '正在提交议题'}</h2>
                  <p>正在把不同的声音，放上同一张桌。</p>
                  <blockquote>{state.query}</blockquote>
                  <div className={styles.loadingBar} aria-hidden="true" />
                  <p className={styles.progress}>
                    {state.job
                      ? `已收集 ${state.job.progress.collectedSources} / 目标 ${state.job.progress.targetSources} 条来源`
                      : '检索预算 30 条 · 正在连接服务'}
                  </p>
                  {state.reconnecting && (
                    <p className={styles.connection}>网络暂时不稳定，正在延长间隔重连…</p>
                  )}
                  <small>来源收集数量不代表分析完成百分比。</small>
                </section>
              )}
              {state.phase === 'error' && (
                <section className={styles.failure} role="alert">
                  <span className={styles.eyebrow}>ROUND TABLE / RETRY</span>
                  <div className={styles.failureMark} aria-hidden="true">
                    !
                  </div>
                  <h2>
                    这次没能把问题
                    <br />
                    <em>放上圆桌。</em>
                  </h2>
                  <p>{state.error?.message}</p>
                  <blockquote>{state.query}</blockquote>
                  <div className={styles.actions}>
                    <button type="button" onClick={() => start(state.query)}>
                      重新提交
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        reset()
                        input.current?.focus()
                      }}
                    >
                      修改问题
                    </button>
                  </div>
                </section>
              )}
              {state.result && (
                <AnalysisResult result={state.result} selected={selected} onSelect={setSelected} />
              )}
            </aside>
          </div>
        )}
        <footer className={styles.footer}>
          <span>交锋 · 圆桌探索</span>
          <span>理解分歧，从看见彼此的理由开始。</span>
          <span>基于知乎内容 · AI 辅助归纳</span>
        </footer>
      </main>
    </div>
  )
}
