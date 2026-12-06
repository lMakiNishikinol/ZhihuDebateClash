import { env } from '../config/env.js'
import { AppError } from '../utils/errors.js'
import { ZhihuClient } from './zhihuClient.js'
import { buildQueryProfile, scoreRelatedPost, selectDiverse } from './relatedPostsRanking.js'

export interface RelatedPost {
  id: string
  type: 'question' | 'answer' | 'article'
  title: string
  url: string
  excerpt?: string
  author?: string
  voteUpCount?: number
  publishedAt?: string
  reason?: string
}
export interface RelatedPostsResponse {
  mode: 'live' | 'mock' | 'fallback'
  query: string
  items: RelatedPost[]
  generatedAt: string
}
const client = new ZhihuClient()
const POOL_SIZE = 10
const stopWords = new Set([
  '的',
  '了',
  '和',
  '与',
  '是',
  '在',
  '有',
  '我',
  '你',
  '我们',
  '这个',
  '一个',
  '什么',
  '如何',
  '怎么',
  '是否',
  '应该',
  '还是',
  '后',
  '前',
  '中',
  '对',
  '把',
  '被',
  '再',
  '就',
  '也',
  '很',
  '更',
  '都',
  '这',
  '那',
  '能',
  '会',
  '该',
  '吗',
  '呢',
  'the',
  'and',
  'or',
  'is',
  'a',
  'an',
  'to',
  'of',
])
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
interface Link {
  type: RelatedPost['type']
  id: string
  url: string
  questionUrl?: string
}
interface Ranked {
  post: RelatedPost
  score: number
  relevanceScore?: number
  index: number
}
type RecordValue = Record<string, unknown>
const record = (value: unknown): RecordValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {}

export async function getRelatedPosts(
  rawQuery: unknown,
  rawLimit?: unknown,
  ranking: 'v1' | 'v2' = 'v2', // Internal comparison only; HTTP route accepts no ranking parameter.
): Promise<RelatedPostsResponse> {
  const { query, limit } = parseInput(rawQuery, rawLimit)
  if (env.MOCK_MODE)
    return {
      mode: 'mock',
      query,
      items: mockItems(query).slice(0, limit),
      generatedAt: new Date().toISOString(),
    }
  const question = findQuestion(query)
  const ranked = question ? await fromQuestion(question) : await fromSearch(query, ranking)
  const unique = new Map<string, Ranked>()
  for (const candidate of ranked) {
    const previous = unique.get(candidate.post.url)
    if (!previous || compare(candidate, previous) < 0) unique.set(candidate.post.url, candidate)
  }
  const ordered = [...unique.values()].sort(compare)
  const selected = ranking === 'v2' && !question ? selectDiverse(ordered, limit) : ordered.slice(0, limit)
  return {
    mode: 'live',
    query,
    items: selected.map((item) => item.post),
    generatedAt: new Date().toISOString(),
  }
}
function parseInput(rawQuery: unknown, rawLimit: unknown) {
  if (typeof rawQuery !== 'string' || !rawQuery.trim() || rawQuery.trim().length > 300)
    throw new AppError(400, 'INVALID_REQUEST', 'query 必须是 1 到 300 个字符的议题。')
  const limit =
    rawLimit === undefined
      ? 3
      : typeof rawLimit === 'number'
        ? rawLimit
        : typeof rawLimit === 'string' && /^[1-3]$/.test(rawLimit.trim())
          ? Number(rawLimit)
          : NaN
  if (!Number.isInteger(limit) || limit < 1 || limit > 3)
    throw new AppError(400, 'INVALID_REQUEST', 'limit 必须是 1 到 3 之间的整数。')
  return { query: rawQuery.trim(), limit }
}
async function fromSearch(query: string, ranking: 'v1' | 'v2'): Promise<Ranked[]> {
  const response = await client.search(query, POOL_SIZE)
  const terms = keywords(query)
  const profile = ranking === 'v2' ? buildQueryProfile(query) : undefined
  return items(response).flatMap((raw, index) => {
    const value = record(raw),
      post = searchPost(value)
    if (!post) return []
    if (profile) {
      const scored = scoreRelatedPost(profile, post)
      if (!scored) return []
      post.reason = scored.reason
      return [{ post, score: scored.score, relevanceScore: scored.relevanceScore, index }]
    }
    const titleHits = terms.filter((term) => contains(post.title, term))
    const excerptHits = terms.filter((term) => contains(post.excerpt ?? '', term))
    const hits = terms.filter((term) => titleHits.includes(term) || excerptHits.includes(term))
    if (!hits.length) return []
    post.reason = `命中议题关键词：${hits.slice(0, 6).join('、')}`
    return [{ post, score: titleHits.length * 3 + excerptHits.length, index }]
  })
}
async function fromQuestion(questionUrl: string): Promise<Ranked[]> {
  // The documented answer payload has URLs/summaries, not titles. Resolve observed titles
  // using the existing search endpoint instead of fabricating an answer heading.
  const response = await client.questionAnswers(questionUrl, POOL_SIZE, 0)
  const answers = items(response)
    .map((raw) => ({ raw: record(raw), link: parseLink(record(raw).Url) }))
    .filter(
      (item): item is { raw: RecordValue; link: Link } =>
        item.link?.type === 'answer' && item.link.questionUrl === questionUrl,
    )
  if (!answers.length) return []
  await new Promise<void>((resolve) => setTimeout(resolve, env.ZHIHU_REQUEST_DELAY_MS))
  const metadata = items(await client.search(questionUrl, POOL_SIZE)).map(record)
  const parent = metadata.find(
    (item) => parseLink(item.Url)?.questionUrl === questionUrl && clean(item.Title),
  )
  return answers.flatMap(({ raw, link }, index) => {
    const exact = metadata.find((item) => parseLink(item.Url)?.url === link.url)
    const title = clean(exact?.Title) ?? clean(parent?.Title)
    if (!title) return []
    const post: RelatedPost = {
      id: link.id,
      type: 'answer',
      title,
      url: link.url,
      reason: '来自指定知乎问题下的回答',
    }
    optional(post, 'excerpt', clean(raw.Summary) ?? clean(exact?.ContentText))
    // A question author is not the author of every answer below it.
    optional(post, 'author', clean(exact?.AuthorName))
    optional(post, 'voteUpCount', count(raw.VoteUpCount) ?? count(exact?.VoteUpCount))
    return [{ post, score: 0, index }]
  })
}
function searchPost(value: RecordValue): RelatedPost | undefined {
  const link = parseLink(value.Url),
    title = clean(value.Title)
  if (!link || !title) return undefined
  const declaredType =
    typeof value.ContentType === 'string' ? value.ContentType.trim().toLowerCase() : undefined
  if (declaredType && declaredType !== link.type) return undefined
  const post: RelatedPost = { id: link.id, type: link.type, title, url: link.url }
  optional(post, 'excerpt', clean(value.ContentText))
  optional(post, 'author', clean(value.AuthorName))
  optional(post, 'voteUpCount', count(value.VoteUpCount))
  // EditTime is not a publication timestamp; publishedAt stays absent.
  return post
}
function optional<K extends 'excerpt' | 'author' | 'voteUpCount'>(
  post: RelatedPost,
  key: K,
  value: RelatedPost[K],
) {
  if (value !== undefined) Object.assign(post, { [key]: value })
}
function items(response: unknown): unknown[] {
  const data = record(record(response).Data)
  if (data.Items === undefined) return []
  if (!Array.isArray(data.Items))
    throw new AppError(502, 'ZHIHU_UPSTREAM_ERROR', '知乎相关帖子返回结构异常。')
  return data.Items.slice(0, POOL_SIZE)
}
function compare(a: Ranked, b: Ranked) {
  return (
    b.score - a.score ||
    (b.post.voteUpCount ?? -1) - (a.post.voteUpCount ?? -1) ||
    a.index - b.index
  )
}
function parseLink(value: unknown): Link | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined
    const path = url.pathname.replace(/\/$/, '')
    if (['www.zhihu.com', 'zhihu.com'].includes(url.hostname)) {
      const match = path.match(/^\/question\/(\d+)(?:\/answer\/(\d+))?$/)
      if (!match) return undefined
      const questionUrl = `https://www.zhihu.com/question/${match[1]}`
      return match[2]
        ? {
            type: 'answer',
            id: `zhihu-answer-${match[2]}`,
            url: `${questionUrl}/answer/${match[2]}`,
            questionUrl,
          }
        : { type: 'question', id: `zhihu-question-${match[1]}`, url: questionUrl, questionUrl }
    }
    const article = url.hostname === 'zhuanlan.zhihu.com' ? path.match(/^\/p\/(\d+)$/) : undefined
    if (article)
      return {
        type: 'article',
        id: `zhihu-article-${article[1]}`,
        url: `https://zhuanlan.zhihu.com/p/${article[1]}`,
      }
  } catch {
    /* No homepage or external-link fallback. */
  }
  return undefined
}
function findQuestion(query: string) {
  const urls = query.match(/https?:\/\/[^\s<>"'，。！？；、（）【】]+/gi) ?? []
  for (const raw of urls) {
    const link = parseLink(raw.replace(/[)\]},.;!?]+$/, ''))
    if (link?.questionUrl) return link.questionUrl
  }
  return undefined
}
function keywords(query: string) {
  return [
    ...new Set(
      [...segmenter.segment(query.normalize('NFKC').toLowerCase())]
        .filter((part) => part.isWordLike && !stopWords.has(part.segment))
        .map((part) => part.segment),
    ),
  ]
}
function contains(text: string, term: string) {
  const normalized = text.normalize('NFKC').toLowerCase()
  if (/^[a-z0-9]+$/.test(term))
    return new RegExp(`(?<![a-z0-9])${term}(?![a-z0-9])`).test(normalized)
  return normalized.includes(term)
}
function clean(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const text = value
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/[\u0000-\u001f\u007f\u200b\ufeff]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return text || undefined
}
function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}
function mockItems(query: string): RelatedPost[] {
  if (query === 'mock:no-results') return []
  return (['question', 'answer', 'article'] as const).map((type, i) => ({
    id: `mock-${type}-${i + 1}`,
    type,
    title: `[Mock] ${query}：${type} 联调样例`,
    url: `https://example.invalid/mock/related-posts/${type}/${i + 1}`,
    excerpt: '仅用于确定性界面联调，不是真实知乎内容。',
    reason: 'Mock 联调样例，不代表真实相关性',
  }))
}
