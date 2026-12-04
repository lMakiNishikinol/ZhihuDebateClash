import { useState } from 'react'
import type { RoundtableAnalysis, Viewpoint } from '@/api/roundtable/types'
import { SourceList } from '@/components/SourceList/SourceList'
import styles from './AnalysisResult.module.css'

const modeLabels = {
  mock: 'Mock · 示例数据',
  live: 'Live · 实时分析',
  fallback: 'Fallback · 降级分析',
}
export function AnalysisResult({
  result,
  selected,
  onSelect,
}: {
  result: RoundtableAnalysis
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const viewpoint = result.viewpoints.find((item) => item.id === selected)
  return (
    <div>
      <div className={styles.top}>
        <span>议题探索</span>
        <span className={styles.mode}>{modeLabels[result.mode]}</span>
      </div>
      <h2 className={styles.topic}>{result.topic.query}</h2>
      <section className={styles.summary} aria-label="AI 总结">
        <h3>AI 总结</h3>
        <p>{result.summary}</p>
      </section>
      <p className={styles.note}>
        已收集 {result.retrieval.collectedSources} 条来源 · 检索预算{' '}
        {result.retrieval.requestedBudget}
        {result.retrieval.providerLimitApplied ? ' · 已应用接口数量限制' : ''}
      </p>
      {result.mode === 'mock' && (
        <p className={styles.notice}>
          当前是后端 Mock 示例，观点与来源仅用于演示流程，不代表对本议题的实时检索结果。
        </p>
      )}
      {result.mode === 'fallback' && (
        <p className={styles.notice}>本次使用降级分析，请结合来源原文审慎阅读。</p>
      )}
      {result.warnings.length > 0 && (
        <section className={styles.warnings} aria-label="分析提示">
          <h3>分析提示</h3>
          <ul>
            {result.warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="全部观点">
        <div className={styles.heading}>
          <h3>在场的观点</h3>
          <span>{result.viewpoints.length} 个视角</span>
        </div>
        <div className={styles.views}>
          {result.viewpoints.map((view, i) => (
            <button
              key={view.id}
              aria-pressed={selected === view.id}
              onClick={() => onSelect(selected === view.id ? null : view.id)}
              className={`${styles.view} ${selected === view.id ? styles.active : ''}`}
            >
              <span className={styles.number}>{String(i + 1).padStart(2, '0')}</span>
              <span>
                <strong>{view.label}</strong>
                <small>{view.summary}</small>
              </span>
              <span aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
        {!result.viewpoints.length && <p className={styles.note}>本次未返回观点。</p>}
      </section>
      {viewpoint && (
        <ViewpointDetail
          key={viewpoint.id}
          viewpoint={viewpoint}
          result={result}
          onClose={() => onSelect(null)}
        />
      )}
      <details className={styles.allSources}>
        <summary>全部来源 · {result.sources.length}</summary>
        <SourceList ids={result.sources.map((source) => source.id)} sources={result.sources} />
      </details>
      <p className={styles.note}>
        AI 基于当前来源归纳，非答主原话。分类支持度表示 AI
        对归类受到来源支持的把握，不代表观点正确率。
      </p>
    </div>
  )
}
function ViewpointDetail({
  viewpoint,
  result,
  onClose,
}: {
  viewpoint: Viewpoint
  result: RoundtableAnalysis
  onClose: () => void
}) {
  const [subId, setSubId] = useState(viewpoint.subViewpoints[0]?.id)
  const sub = viewpoint.subViewpoints.find((item) => item.id === subId)
  return (
    <section className={styles.detail} aria-label="观点详情">
      <button className={styles.back} onClick={onClose}>
        ← 收起观点详情
      </button>
      <h3>{viewpoint.label}</h3>
      <p>{viewpoint.summary}</p>
      <p className={styles.note}>分类支持度 {Math.round(viewpoint.confidence * 100)}% · 非正确率</p>
      <details>
        <summary>大观点来源依据</summary>
        <SourceList ids={viewpoint.sourceIds} sources={result.sources} />
      </details>
      <h4>继续深入这个观点</h4>
      <div className={styles.subs}>
        {viewpoint.subViewpoints.map((item) => (
          <button key={item.id} aria-pressed={subId === item.id} onClick={() => setSubId(item.id)}>
            {item.label}
            <span>{subId === item.id ? ' −' : ' +'}</span>
          </button>
        ))}
      </div>
      {!sub && <p className={styles.note}>暂无子观点。</p>}
      {sub && (
        <div className={styles.evidence} aria-label="子观点详情">
          <h4>{sub.label}</h4>
          <p>{sub.summary}</p>
          <p className={styles.note}>分类支持度 {Math.round(sub.confidence * 100)}% · 非正确率</p>
          <details>
            <summary>子观点来源依据</summary>
            <SourceList ids={sub.sourceIds} sources={result.sources} />
          </details>
          <h4>具体论据</h4>
          {sub.arguments.length ? (
            sub.arguments.map((argument, i) => (
              <article key={i} className={styles.argument}>
                <p>{argument.text}</p>
                <SourceList ids={argument.sourceIds} sources={result.sources} />
              </article>
            ))
          ) : (
            <p className={styles.note}>暂无具体论据。</p>
          )}
          <h4>成立条件</h4>
          {sub.conditions.length ? (
            <ul>
              {sub.conditions.map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.note}>暂无成立条件说明。</p>
          )}
          <h4>潜在风险</h4>
          {sub.risks.length ? (
            <ul>
              {sub.risks.map((text, i) => (
                <li key={i}>{text}</li>
              ))}
            </ul>
          ) : (
            <p className={styles.note}>暂无风险说明。</p>
          )}
        </div>
      )}
    </section>
  )
}
