import { useEffect, useRef, useState } from 'react'
import { apiClient } from '@/api/apiClient'

/** 后端一条相关帖子 */
export interface RelatedPost {
  id: string
  title: string
  /** 知乎原文链接 */
  href: string
  /** 卡片上那行小字：问题 / 回答 / 文章 */
  meta: string
}

interface RelatedResponse {
  items?: Array<{
    id?: string
    type?: string
    title?: string
    url?: string
  }>
}

const TYPE_LABEL: Record<string, string> = {
  question: '知乎问题',
  answer: '知乎回答',
  article: '知乎文章',
}

/**
 * 相关帖子。后端目前没有这个端点（见 docs/前端-待接入-相关帖子接口.md），
 * 请求失败就当作没有，返回空数组、由界面显示无字装饰，不拿别的数据冒充。
 * `unsupported` 是模块级哨兵：确认不存在后本轮不再重试，避免每张桌都打一次 404。
 */
let unsupported = false

export function useRelatedPosts(query: string): RelatedPost[] {
  const [posts, setPosts] = useState<RelatedPost[]>([])
  const requested = useRef('')

  useEffect(() => {
    if (unsupported || !query || requested.current === query) return
    requested.current = query
    let alive = true

    apiClient
      .get<RelatedResponse>('/topics/related-posts', { params: { query, limit: 3 } })
      .then((response) => {
        if (!alive) return
        const items = Array.isArray(response.data?.items) ? response.data.items : []
        setPosts(
          items
            .filter((item) => item.title && item.url)
            .slice(0, 3)
            .map((item, index) => ({
              id: item.id ?? `related-${index}`,
              title: item.title as string,
              href: item.url as string,
              meta: TYPE_LABEL[item.type ?? ''] ?? '知乎',
            })),
        )
      })
      .catch(() => {
        unsupported = true
        if (alive) setPosts([])
      })

    return () => {
      alive = false
    }
  }, [query])

  return posts
}
