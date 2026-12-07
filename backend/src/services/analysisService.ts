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
  hasEngagementData,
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

  if (deep) {
    const questionUrls = uniqueQuestionUrls(items)
    // question_answers 只返回摘要和链接，不含互动量与时间。
    // 扩到预算即可；额外超采无法提升互动排序，只会消耗问题发现额度。
    const candidatePoolTarget = request.retrievalBudget
    const questionStates = questionUrls.map((url) => ({
      url, offset: 0, isEnd: false, visitedOffsets: new Set<number>(), noGrowthPages: 0,
    }))

    expansion: while (filtered.items.length < candidatePoolTarget && questionStates.some((state) => !state.isEnd)) {
      for (const state of questionStates) {
        if (state.isEnd || filtered.items.length >= candidatePoolTarget) {
          continue
        }

        onProgress?.({
          stage: 'collecting_answers',
          collectedSources: Math.min(filtered.items.length, request.retrievalBudget),
          targetSources: request.retrievalBudget,
        })

        // Space every attempt, including the first expansion after search and attempts after failures.
        await wait(env.ZHIHU_REQUEST_DELAY_MS)
        const activeQuestions = Math.max(1, questionStates.filter((item) => !item.isEnd).length)
        const remaining = candidatePoolTarget - filtered.items.length
        const pageSize = Math.min(50, Math.max(10, Math.ceil(remaining / activeQuestions)))
        let answerResponse
        state.visitedOffsets.add(state.offset)
        try {
          answerResponse = await zhihuClient.questionAnswers(state.url, pageSize, state.offset)
        } catch (error) {
          if (error instanceof AppError && error.code === 'ZHIHU_RATE_LIMITED') {
            warnings.push('回答扩展触发知乎频率限制，已停止所有问题的扩展，并使用已收集的来源继续分析。')
            break expansion
          }
          if (error instanceof AppError && error.code === 'ZHIHU_UPSTREAM_ERROR') {
            warnings.push('部分问题的回答扩展暂时不可用，已保留当前来源并继续检查其他问题。')
            state.isEnd = true
            continue
          }
          throw error
        }
        const before = filtered.items.length
        for (const answer of answerResponse.Data?.Items ?? []) {
          const candidate = toAnswerCandidate(answer)
          if (candidate) {
            candidates.push(candidate)
          }
          filtered = filterAndRankCandidates(candidates)
        }

        const paging = answerResponse.Data?.Paging
        const nextOffset = paging?.NextOffset === undefined ? undefined : Number(paging.NextOffset)
        state.noGrowthPages = filtered.items.length > before ? 0 : state.noGrowthPages + 1
        state.isEnd = paging?.IsEnd !== false || nextOffset === undefined
          || !Number.isSafeInteger(nextOffset) || nextOffset <= state.offset
          || state.visitedOffsets.has(nextOffset) || state.noGrowthPages >= 2
        if (paging?.IsEnd === false && state.isEnd && filtered.items.length < candidatePoolTarget) {
          warnings.push('部分问题的分页游标无效或连续页面未增加有效来源，已停止该问题的扩展。')
        }
        if (!state.isEnd && nextOffset !== undefined) {
          state.offset = nextOffset
        }
      }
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

  const selected = filtered.items.slice(0, request.retrievalBudget)
  appendFilterWarnings(warnings, {
    ...filtered.stats,
    unknownEngagement: selected.filter((item) => !hasEngagementData(item)).length,
  })
  const sources = selected.map((item, index) => toSource(item, index))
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
    commentCount: item.CommentCount,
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
    commentCount: item.CommentCount,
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
    commentCount: item.commentCount,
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
  if (stats.unknownEngagement > 0) {
    warnings.push(
      `${stats.unknownEngagement} 条最终来源的评论、赞同和收藏数据均未提供，已按互动信息未知的补充来源处理。`,
    )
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
