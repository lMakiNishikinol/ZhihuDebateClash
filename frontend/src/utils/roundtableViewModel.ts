/**
 * 把后端 RoundtableAnalysis 整理成页面视图模型。
 *
 * 后端是规范化结构：观点、子观点、论据各自用 sourceIds 引用扁平的 sources 数组。
 * 渲染层需要的是「每个观点自带已解析的来源」的嵌套结构，避免在组件里反复查表。
 * 本文件只做纯函数转换，不涉及任何 React。
 */
import type {
  AnalysisMode,
  AnalysisProgress,
  RoundtableAnalysis,
  Source,
  SubViewpoint,
  Viewpoint,
} from '@/api/roundtable/types'

/**
 * 观点配色标识。后端不提供视觉信息，这里按观点顺序稳定分配，
 * 保证同一份结果每次渲染颜色一致（不用随机，避免刷新后跳色）。
 * 具体色值由页面在 CSS 变量里定义，本层只给语义名字。
 */
export type ViewpointTone = 'primary' | 'secondary' | 'tertiary' | 'quaternary'

const TONES: readonly ViewpointTone[] = ['primary', 'secondary', 'tertiary', 'quaternary']

/** 已解析出原对象与链接的论据，渲染时不用再查 sources */
export interface SourceRef {
  id: string
  title: string
  url: string
  author?: string
  excerpt: string
  /** 知乎原问题的展示域名，供「查看原文」按钮使用 */
  host: string
}

/** 空引用（AI 未给出依据）时的占位，页面对应显示「待补充依据」 */
export interface MissingSourceRef {
  id: string
  missing: true
}

export type ResolvedSource = SourceRef | MissingSourceRef

export interface ArgumentView {
  text: string
  /** 已解析的来源；空数组表示该论据暂无可核查依据 */
  sources: SourceRef[]
  /** 存在引用但解析失败时的缺失 id，便于页面提示「依据待补充」 */
  missingSourceIds: string[]
}

export interface SubViewpointView {
  id: string
  label: string
  summary: string
  arguments: ArgumentView[]
  conditions: string[]
  risks: string[]
  /** 子观点直接引用的来源，已去重并排除论据里已出现的重复项 */
  sources: SourceRef[]
  /** 0～1，语义是「分类被来源支持的程度」，不是正确率 */
  confidence: number
}

export function sourcesOfSubViewpoints(subViewpoints: SubViewpointView[]): SourceRef[] {
  const sources = subViewpoints.flatMap((sub) => [
    ...sub.sources,
    ...sub.arguments.flatMap((argument) => argument.sources),
  ])
  return [...new Map(sources.map((source) => [source.id, source])).values()]
}

export interface ViewpointView {
  id: string
  label: string
  summary: string
  /** 稳定的配色标识，按数组下标分配 */
  tone: ViewpointTone
  /** 用于总览卡片的一句话摘要，取 summary 首句 */
  headline: string
  subViewpoints: SubViewpointView[]
  /** 该观点下所有去重来源的条数，供「N 条依据」这类文案使用 */
  sourceCount: number
  sources: SourceRef[]
  confidence: number
}

export interface RoundtableView {
  sessionId: string
  mode: AnalysisMode
  /** 用户提交的问题（来自 topic.query，与 result 保持一致） */
  query: string
  summary: string
  viewpoints: ViewpointView[]
  /** 全局来源表，仍保留扁平结构供「全部来源」面板使用 */
  sources: Source[]
  warnings: string[]
  retrieval: {
    requestedBudget: number
    collectedSources: number
    providerLimitApplied: boolean
    /** 是否需要向用户解释「为什么少于预算」 */
    isShortOfBudget: boolean
  }
  generatedAt: string
}

/**
 * 从知乎 URL 取展示域名。失败时回退到固定文案，
 * 不抛错——来源链接异常不应该让整页渲染失败。
 */
function toHost(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '')
  } catch {
    return '链接不可用'
  }
}

function toSourceRef(source: Source): SourceRef {
  return {
    id: source.id,
    title: source.title,
    url: source.url,
    author: source.author,
    excerpt: source.excerpt,
    host: toHost(source.url),
  }
}

/**
 * 把后端 `Source` 转成可直接渲染的 `SourceRef`。
 *
 * 结果页的「全部来源」面板只有扁平的 `sources`，需要同一套解析逻辑，
 * 因此把这个转换单独导出，避免页面自己再拼一遍域名。
 */
export function sourceRefOf(source: Source): SourceRef {
  return toSourceRef(source)
}

/** 取第一句作为总览卡片标题，避免长段落挤爆卡片 */
export function firstSentence(text: string, maxLength = 40): string {
  const trimmed = text.trim()
  const match = trimmed.match(/^[^。！？.!?\n]+/)
  const sentence = match ? match[0] : trimmed
  return sentence.length > maxLength ? `${sentence.slice(0, maxLength)}…` : sentence
}

function resolveArguments(
  argumentsList: SubViewpoint['arguments'],
  sourceMap: Map<string, SourceRef>,
): { items: ArgumentView[]; usedIds: Set<string> } {
  const usedIds = new Set<string>()

  const items = argumentsList.map((argument) => {
    const sources: SourceRef[] = []
    const missingSourceIds: string[] = []

    for (const id of argument.sourceIds) {
      const source = sourceMap.get(id)
      if (source) {
        sources.push(source)
        usedIds.add(id)
      } else {
        missingSourceIds.push(id)
      }
    }

    return { text: argument.text, sources, missingSourceIds }
  })

  return { items, usedIds }
}

function toSubViewpointView(
  sub: SubViewpoint,
  sourceMap: Map<string, SourceRef>,
): SubViewpointView {
  const { items, usedIds } = resolveArguments(sub.arguments, sourceMap)

  // 子观点自身的 sourceIds 去重后补上，排除论据里已经出现过的，避免同一来源重复展示
  const sources: SourceRef[] = []
  for (const id of sub.sourceIds) {
    if (usedIds.has(id)) {
      continue
    }
    const source = sourceMap.get(id)
    if (source) {
      sources.push(source)
      usedIds.add(id)
    }
  }

  return {
    id: sub.id,
    label: sub.label,
    summary: sub.summary,
    arguments: items,
    conditions: sub.conditions,
    risks: sub.risks,
    sources,
    confidence: sub.confidence,
  }
}

function toViewpointView(
  viewpoint: Viewpoint,
  index: number,
  sourceMap: Map<string, SourceRef>,
): ViewpointView {
  const usedIds = new Set<string>()

  const subViewpoints = viewpoint.subViewpoints.map((sub) => {
    const view = toSubViewpointView(sub, sourceMap)
    for (const argument of view.arguments) {
      for (const source of argument.sources) {
        usedIds.add(source.id)
      }
    }
    for (const source of view.sources) {
      usedIds.add(source.id)
    }
    return view
  })

  // 观点层自己的引用，去重后并入计数，但不重复挂到子观点上
  for (const id of viewpoint.sourceIds) {
    if (sourceMap.has(id)) {
      usedIds.add(id)
    }
  }

  return {
    id: viewpoint.id,
    label: viewpoint.label,
    summary: viewpoint.summary,
    tone: TONES[index % TONES.length] ?? 'primary',
    headline: firstSentence(viewpoint.summary),
    subViewpoints,
    sourceCount: usedIds.size,
    sources: [...usedIds].map((id) => sourceMap.get(id)!),
    confidence: viewpoint.confidence,
  }
}

/**
 * 主转换入口。sources 为空或引用缺失都不会抛错，
 * 而是把缺失情况如实传递给页面，由页面决定是否提示「依据待补充」。
 */
export function toRoundtableView(analysis: RoundtableAnalysis): RoundtableView {
  const sourceMap = new Map(analysis.sources.map((source) => [source.id, toSourceRef(source)]))

  return {
    sessionId: analysis.sessionId,
    mode: analysis.mode,
    query: analysis.topic.query,
    summary: analysis.summary,
    viewpoints: analysis.viewpoints.map((viewpoint, index) =>
      toViewpointView(viewpoint, index, sourceMap),
    ),
    sources: analysis.sources,
    warnings: analysis.warnings,
    retrieval: {
      ...analysis.retrieval,
      isShortOfBudget: analysis.retrieval.collectedSources < analysis.retrieval.requestedBudget,
    },
    generatedAt: analysis.generatedAt,
  }
}

/* ------------------------------------------------------------------ */
/* 进度展示                                                            */
/* ------------------------------------------------------------------ */

export interface ProgressView {
  /** 0～1，用于进度条。目标为 0 时返回 0，避免除零 */
  ratio: number
  /** 「已收集 12 / 30 条来源」这类文案的数据 */
  collected: number
  target: number
  /** 是否处于收集来源的阶段（此时展示条数才有意义） */
  isCollecting: boolean
}

export function toProgressView(progress: AnalysisProgress | undefined): ProgressView | undefined {
  if (!progress) {
    return undefined
  }

  const { collectedSources, targetSources } = progress
  const ratio = targetSources > 0 ? Math.min(collectedSources / targetSources, 1) : 0

  return {
    ratio,
    collected: collectedSources,
    target: targetSources,
    isCollecting: progress.stage === 'collecting_answers' || progress.stage === 'searching',
  }
}
