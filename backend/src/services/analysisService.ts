import { buildMockAnalysis } from '../fixtures/roundtable.mock.js'
import {
  AnalyzeRequestSchema,
  type AnalyzeRequest,
  type RoundtableAnalysis,
} from '../schemas/roundtable.js'
import { AppError } from '../utils/errors.js'
import { ZhihuClient, type ZhihuAnswerItem, type ZhihuSearchItem } from './zhihuClient.js'
import { env } from '../config/env.js'
import { buildAiPrompt, parseAiAnalysis } from './aiParser.js'
import {
  filterAndRankCandidates,
  rankScore,
  type SourceCandidate,
} from './sourceFilter.js'

const zhihuClient = new ZhihuClient()

export interface DeepAnalysisProgress {
  stage: 'queued' | 'searching' | 'collecting_answers' | 'analyzing'
  collectedSources: number
  targetSources: number
}

export async function analyzeRoundtable(input: unknown): Promise<RoundtableAnalysis> {
  const request: AnalyzeRequest = AnalyzeRequestSchema.parse(input)
  return analyzeRequest(request, false)
}

export async function analyzeRoundtableDeep(
  input: unknown,
  onProgress?: (progress: DeepAnalysisProgress) => void,
): Promise<RoundtableAnalysis> {
  const request: AnalyzeRequest = AnalyzeRequestSchema.parse(input)
  return analyzeRequest(request, true, onProgress)
}

async function analyzeRequest(
  request: AnalyzeRequest,
  deep: boolean,
  onProgress?: (progress: DeepAnalysisProgress) => void,
): Promise<RoundtableAnalysis> {

  if (env.MOCK_MODE) {
    return buildMockAnalysis(request)
  }

  onProgress?.({ stage: deep ? 'searching' : 'analyzing', collectedSources: 0, targetSources: request.retrievalBudget })
  const searchCount = Math.min(request.retrievalBudget, 10)
  const searchResponse = await zhihuClient.search(request.query, searchCount)
  const items = searchResponse.Data?.Items ?? []
  if (items.length === 0) {
    throw new AppError(404, 'NO_ZHIHU_RESULTS', '没有找到相关知乎内容，请换个问法试试。')
  }

  const candidates: SourceCandidate[] = items.map(toSearchCandidate)
  const warnings: string[] = []
  let filtered = filterAndRankCandidates(candidates)

  if (deep && request.retrievalBudget > filtered.items.length) {
    const questionUrls = uniqueQuestionUrls(items)
    for (const questionUrl of questionUrls) {
      if (filtered.items.length >= request.retrievalBudget) {
        break
      }

      onProgress?.({
        stage: 'collecting_answers',
        collectedSources: filtered.items.length,
        targetSources: request.retrievalBudget,
      })

      let offset = 0
      let isEnd = false
      while (filtered.items.length < request.retrievalBudget && !isEnd) {
        if (offset > 0 || candidates.length > items.length) {
          await wait(env.ZHIHU_REQUEST_DELAY_MS)
        }
        const remaining = request.retrievalBudget - filtered.items.length
        let answerResponse
        try {
          answerResponse = await zhihuClient.questionAnswers(questionUrl, Math.min(50, remaining), offset)
        } catch (error) {
          if (error instanceof AppError && (error.code === 'ZHIHU_RATE_LIMITED' || error.code === 'ZHIHU_UPSTREAM_ERROR')) {
            warnings.push('扩展回答时触发知乎接口限制，已使用当前已收集的来源继续分析。')
            break
          }
          throw error
        }
        for (const answer of answerResponse.Data?.Items ?? []) {
          const candidate = toAnswerCandidate(answer)
          if (candidate) {
            candidates.push(candidate)
          }
          filtered = filterAndRankCandidates(candidates)
          if (filtered.items.length >= request.retrievalBudget) {
            break
          }
        }

        const paging = answerResponse.Data?.Paging
        const nextOffset = paging?.NextOffset === undefined ? undefined : Number(paging.NextOffset)
        isEnd = paging?.IsEnd !== false || nextOffset === undefined || nextOffset === offset
        if (!isEnd && nextOffset !== undefined) {
          offset = nextOffset
        }
      }
      filtered = filterAndRankCandidates(candidates)
    }

    if (filtered.items.length < request.retrievalBudget) {
      warnings.push(
        questionUrls.length === 0
          ? '初次搜索没有找到可展开的问题链接，当前只能使用搜索结果摘要。'
          : `当前只收集到 ${filtered.items.length} 条符合筛选条件的来源，少于目标预算 ${request.retrievalBudget} 条。`,
      )
    }
  }

  filtered = filterAndRankCandidates(candidates)
  if (filtered.items.length === 0) {
    throw new AppError(404, 'NO_ZHIHU_RESULTS', '没有找到近两年内符合条件的知乎文章或回答。')
  }

  appendFilterWarnings(warnings, filtered.stats)
  const sources = filtered.items.slice(0, request.retrievalBudget).map((item, index) => toSource(item, index))
  onProgress?.({ stage: 'analyzing', collectedSources: sources.length, targetSources: request.retrievalBudget })
  const prompt = buildAiPrompt(request.query, sources)
  const rawContent = await zhihuClient.chatCompletion([
    {
      role: 'system',
      content:
        '你是一个严谨的观点分析助手。只根据用户提供的知乎检索资料作答，不编造来源。必须只返回合法 JSON，不要 Markdown 代码块。',
    },
    { role: 'user', content: prompt },
  ])

  const generated = parseAiAnalysis(rawContent, sources.map((source) => source.id))
  warnings.unshift('观点由知乎直答根据检索结果生成，请点击来源核对原文。')
  if (!deep && request.retrievalBudget > searchCount) {
    warnings.push('当前同步接口使用知乎搜索单次最多 10 条；大规模检索请使用异步任务。')
  }
  return {
    sessionId: `live_${Date.now()}`,
    mode: 'live',
    topic: { query: request.query },
    summary: generated.summary,
    viewpoints: generated.viewpoints,
    sources,
    warnings,
    retrieval: {
      requestedBudget: request.retrievalBudget,
      collectedSources: sources.length,
      providerLimitApplied: !deep && request.retrievalBudget > searchCount,
    },
    generatedAt: new Date().toISOString(),
  }
}

function toSearchCandidate(item: ZhihuSearchItem): SourceCandidate {
  return {
    title: item.Title?.trim() || '知乎搜索结果',
    author: item.AuthorName?.trim() || undefined,
    url: item.Url || 'https://www.zhihu.com/',
    excerpt: stripHtml(item.ContentText || ''),
    contentType: item.ContentType,
    contentId: item.ContentID,
    voteUpCount: item.VoteUpCount,
    favoriteCount: item.FavoriteCount,
    authorityLevel: parseAuthorityLevel(item.AuthorityLevel),
    editTime: item.EditTime,
  }
}

function toAnswerCandidate(item: ZhihuAnswerItem): SourceCandidate | null {
  if (!item.Url || !item.Summary) {
    return null
  }
  return {
    title: `知乎回答摘要${item.ContentToken ? ` · ${item.ContentToken}` : ''}`,
    url: item.Url,
    excerpt: stripHtml(item.Summary),
    contentType: item.ContentType || 'Answer',
    contentId: item.ContentToken,
    voteUpCount: item.VoteUpCount,
    favoriteCount: item.FavoriteCount,
    authorityLevel: parseAuthorityLevel(item.AuthorityLevel),
    editTime: item.EditTime,
  }
}

function toSource(item: SourceCandidate, index: number) {
  return {
    id: `s${index + 1}`,
    title: item.title || `知乎结果 ${index + 1}`,
    author: item.author,
    url: item.url,
    excerpt: item.excerpt,
    contentType: item.contentType,
    publishedAt: item.editTime ? new Date(item.editTime * 1000).toISOString() : undefined,
    voteUpCount: item.voteUpCount,
    favoriteCount: item.favoriteCount,
    authorityLevel: item.authorityLevel,
    rankingScore: Number(rankScore(item).toFixed(4)),
  }
}

function appendFilterWarnings(
  warnings: string[],
  stats: ReturnType<typeof filterAndRankCandidates>['stats'],
) {
  if (stats.filteredByType > 0) {
    warnings.push(`已过滤 ${stats.filteredByType} 条非文章/回答内容。`)
  }
  if (stats.filteredByDate > 0) {
    warnings.push(`已过滤 ${stats.filteredByDate} 条超过近两年范围的内容。`)
  }
  if (stats.duplicates > 0) {
    warnings.push(`已合并 ${stats.duplicates} 条重复来源。`)
  }
  if (stats.unknownDate > 0) {
    warnings.push(`${stats.unknownDate} 条回答摘要缺少时间字段，已保留但未参与时间判断。`)
  }
}

function uniqueQuestionUrls(items: ZhihuSearchItem[]) {
  return [...new Set(items.map((item) => normalizeQuestionUrl(item.Url)).filter((url): url is string => Boolean(url)))]
}

function normalizeQuestionUrl(url?: string) {
  if (!url) {
    return null
  }
  try {
    const parsed = new URL(url)
    const match = parsed.pathname.match(/^\/question\/\d+/)
    return match ? `https://www.zhihu.com${match[0]}` : null
  } catch {
    return null
  }
}

function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function parseAuthorityLevel(value?: string | number) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : undefined
}

function wait(milliseconds: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, milliseconds))
}
