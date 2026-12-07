import { apiClient } from '@/api/apiClient'
import { ApiError, LOCAL_ERROR_CODES } from '@/api/errors'

export type RelatedMode = 'live' | 'mock' | 'fallback'
export type RelatedType = 'question' | 'answer' | 'article'
export interface RelatedPost {
  id: string
  type: RelatedType
  title: string
  href: string
  meta: string
}
export interface RelatedResponse {
  mode: RelatedMode
  query: string
  generatedAt: string
  posts: RelatedPost[]
}
const labels = { question: '知乎问题', answer: '知乎回答', article: '知乎文章' }
function malformed(): never {
  throw new ApiError(LOCAL_ERROR_CODES.malformed, '相关帖子响应格式无效。')
}
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return malformed()
  return value as Record<string, unknown>
}
export function zhihuPostUrl(value: string, type: RelatedType): string | undefined {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined
    const path = url.pathname.replace(/\/$/, '')
    if (type === 'article')
      return url.hostname === 'zhuanlan.zhihu.com' && /^\/p\/\d+$/.test(path)
        ? `https://zhuanlan.zhihu.com${path}`
        : undefined
    if (!['www.zhihu.com', 'zhihu.com'].includes(url.hostname)) return undefined
    const pattern = type === 'answer' ? /^\/question\/\d+\/answer\/\d+$/ : /^\/question\/\d+$/
    return pattern.test(path) ? `https://www.zhihu.com${path}` : undefined
  } catch {
    return undefined
  }
}
export function parseRelatedResponse(value: unknown, query: string): RelatedResponse {
  const body = object(value)
  if (
    !['live', 'mock', 'fallback'].includes(String(body.mode)) ||
    body.query !== query ||
    typeof body.generatedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(
      body.generatedAt,
    ) ||
    !Number.isFinite(Date.parse(body.generatedAt)) ||
    !Array.isArray(body.items)
  )
    return malformed()
  const mode = body.mode as RelatedMode
  const posts: RelatedPost[] = [],
    ids = new Set<string>(),
    urls = new Set<string>()
  for (const raw of body.items) {
    const item = object(raw)
    if (
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      typeof item.title !== 'string' ||
      !item.title.trim() ||
      typeof item.url !== 'string' ||
      !['question', 'answer', 'article'].includes(String(item.type))
    )
      return malformed()
    const type = item.type as RelatedType
    let href: string | undefined
    if (mode === 'mock') {
      try {
        const url = new URL(item.url)
        if (url.protocol !== 'https:' || url.username || url.password) return malformed()
        href = url.href
      } catch {
        return malformed()
      }
    } else href = zhihuPostUrl(item.url, type)
    if (!href) return malformed()
    if (ids.has(item.id) || urls.has(href)) continue
    ids.add(item.id)
    urls.add(href)
    posts.push({ id: item.id, type, title: item.title.trim(), href, meta: labels[type] })
  }
  return { mode, query, generatedAt: body.generatedAt, posts: posts.slice(0, 3) }
}
export async function getRelatedPosts(query: string, signal: AbortSignal) {
  const { data } = await apiClient.get<unknown>('/topics/related-posts', {
    params: { query, limit: 3 },
    signal,
  })
  return parseRelatedResponse(data, query)
}
