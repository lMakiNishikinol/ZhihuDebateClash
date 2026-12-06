import { env } from '../config/env.js'
import { sharedStore } from './memoryStore.js'
import { ZhihuClient, type ZhihuHotItem } from './zhihuClient.js'
import type { ZhihuSession } from './zhihuOAuthService.js'
import { getRecentFavorites, type ZhihuUserContentItem } from './zhihuUserDataService.js'

export type RecommendationMode = 'personalized' | 'hot' | 'cached_hot' | 'static'

export interface QuestionRecommendation {
  title: string
  url?: string
  summary?: string
  thumbnailUrl?: string
  source: 'zhihu_hot' | 'static'
  reason: string
}

export interface RecommendationResult {
  mode: RecommendationMode
  personalized: boolean
  oauthAvailable: boolean
  fallbackReason?: string
  items: QuestionRecommendation[]
  generatedAt: string
}

interface HotCache {
  items: ZhihuHotItem[]
  fetchedAt: string
}

const FRESH_HOT_KEY = 'recommendations:hot:fresh'
const STALE_HOT_KEY = 'recommendations:hot:stale'
const zhihuClient = new ZhihuClient()
let previousHotSelectionKey = ''

const staticQuestions: QuestionRecommendation[] = [
  { title: '大学毕业后，应该考研还是直接工作？', source: 'static', reason: '热门讨论示例' },
  { title: '如何找到真正适合自己的职业方向？', source: 'static', reason: '热门讨论示例' },
  { title: 'AI 时代，普通人最值得培养什么能力？', source: 'static', reason: '热门讨论示例' },
  { title: '远程工作真的比坐班更自由吗？', source: 'static', reason: '热门讨论示例' },
]

export async function getQuestionRecommendations(session: ZhihuSession | undefined, limit: number): Promise<RecommendationResult> {
  const oauthAvailable = Boolean(env.ZHIHU_OAUTH_APP_ID && env.ZHIHU_OAUTH_APP_KEY && env.ZHIHU_OAUTH_REDIRECT_URI)
  const hot = await loadHotItems()
  const candidates = preferQuestions(hot.items)

  if (candidates.length === 0) {
    return {
      mode: 'static',
      personalized: false,
      oauthAvailable,
      fallbackReason: hot.failureReason ?? 'hot_list_empty',
      items: staticQuestions.slice(0, limit),
      generatedAt: new Date().toISOString(),
    }
  }

  if (session) {
    try {
      const favorites = await getRecentFavorites(session, 50)
      const favoriteItems = favorites.Items ?? []
      if (favoriteItems.length > 0) {
        return {
          mode: 'personalized',
          personalized: true,
          oauthAvailable,
          items: rankHotItems(candidates, favoriteItems).slice(0, limit),
          generatedAt: new Date().toISOString(),
        }
      }
      return hotResult(candidates, limit, oauthAvailable, hot.fromCache, 'no_recent_favorites')
    } catch {
      return hotResult(candidates, limit, oauthAvailable, hot.fromCache, 'oauth_user_data_unavailable')
    }
  }

  return hotResult(
    candidates,
    limit,
    oauthAvailable,
    hot.fromCache,
    oauthAvailable ? 'not_logged_in' : 'oauth_not_configured',
  )
}

export function rankHotItems(hotItems: ZhihuHotItem[], favoriteItems: ZhihuUserContentItem[]) {
  const keywords = extractKeywords(favoriteItems.map((item) => `${item.Title ?? ''} ${item.Summary ?? ''}`).join(' '))
  return hotItems
    .map((item, index) => {
      const text = `${item.Title} ${item.Summary}`.toLowerCase()
      let interestScore = 0
      for (const [keyword, weight] of keywords) {
        if (text.includes(keyword)) {
          interestScore += weight
        }
      }
      return { item, index, interestScore }
    })
    .sort((left, right) => right.interestScore - left.interestScore || left.index - right.index)
    .map(({ item, interestScore }) => toRecommendation(
      item,
      interestScore > 0 ? '与你的收藏兴趣相关' : '来自知乎热榜',
    ))
}

async function loadHotItems() {
  const fresh = await sharedStore.get<HotCache>(FRESH_HOT_KEY)
  if (fresh?.items.length) {
    return { items: fresh.items, fromCache: true }
  }

  try {
    const response = await zhihuClient.hotList(30)
    const items = response.Data?.Items?.filter((item) => item.Title && item.Url) ?? []
    if (items.length > 0) {
      const cache: HotCache = { items, fetchedAt: new Date().toISOString() }
      await Promise.all([
        sharedStore.set(FRESH_HOT_KEY, cache, env.RECOMMENDATION_CACHE_TTL_MS),
        sharedStore.set(STALE_HOT_KEY, cache, env.RECOMMENDATION_STALE_TTL_MS),
      ])
      return { items, fromCache: false }
    }
  } catch {
    const stale = await sharedStore.get<HotCache>(STALE_HOT_KEY)
    if (stale?.items.length) {
      return { items: stale.items, fromCache: true, failureReason: 'hot_list_temporarily_unavailable' }
    }
    return { items: [], fromCache: false, failureReason: 'hot_list_unavailable' }
  }

  return { items: [], fromCache: false, failureReason: 'hot_list_empty' }
}

function hotResult(
  items: ZhihuHotItem[],
  limit: number,
  oauthAvailable: boolean,
  fromCache: boolean,
  fallbackReason: string,
): RecommendationResult {
  return {
    mode: fromCache ? 'cached_hot' : 'hot',
    personalized: false,
    oauthAvailable,
    fallbackReason,
    items: nextRandomHotItems(items, limit).map((item) => toRecommendation(item, '来自知乎热榜')),
    generatedAt: new Date().toISOString(),
  }
}

function nextRandomHotItems(items: ZhihuHotItem[], limit: number) {
  let selected = sampleItems(items, limit)
  let selectionKey = hotSelectionKey(selected)
  for (let attempt = 0; attempt < 3 && items.length > selected.length && selectionKey === previousHotSelectionKey; attempt += 1) {
    selected = sampleItems(items, limit)
    selectionKey = hotSelectionKey(selected)
  }
  previousHotSelectionKey = selectionKey
  return selected
}

export function sampleItems<T>(items: T[], limit: number, random: () => number = Math.random) {
  if (items.length === 0 || limit <= 0) {
    return []
  }
  const count = Math.min(limit, items.length)
  const pool = [...items]
  for (let index = 0; index < count; index += 1) {
    const remaining = pool.length - index
    const randomIndex = index + Math.floor(random() * remaining)
    ;[pool[index], pool[randomIndex]] = [pool[randomIndex], pool[index]]
  }
  return pool.slice(0, count)
}

function hotSelectionKey(items: ZhihuHotItem[]) {
  return items.map((item) => item.Url || item.Title).sort().join('\n')
}

function preferQuestions(items: ZhihuHotItem[]) {
  const seen = new Set<string>()
  const unique = items.filter((item) => {
    const key = item.Url || item.Title
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
  return [
    ...unique.filter((item) => /zhihu\.com\/question\//i.test(item.Url)),
    ...unique.filter((item) => !/zhihu\.com\/question\//i.test(item.Url)),
  ]
}

function toRecommendation(item: ZhihuHotItem, reason: string): QuestionRecommendation {
  return {
    title: item.Title,
    url: item.Url,
    summary: item.Summary || undefined,
    thumbnailUrl: item.ThumbnailUrl || undefined,
    source: 'zhihu_hot',
    reason,
  }
}

function extractKeywords(text: string) {
  const counts = new Map<string, number>()
  const latinWords = text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []
  for (const word of latinWords) {
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }

  const chineseChunks = text.match(/[\u4e00-\u9fff]{2,}/g) ?? []
  for (const chunk of chineseChunks) {
    for (let index = 0; index < chunk.length - 1; index += 1) {
      const keyword = chunk.slice(index, index + 2)
      if (!chineseStopWords.has(keyword)) {
        counts.set(keyword, (counts.get(keyword) ?? 0) + 1)
      }
    }
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1]).slice(0, 80)
}

const chineseStopWords = new Set(['什么', '如何', '可以', '一个', '这个', '那个', '是否', '因为', '所以', '还是', '以及'])
