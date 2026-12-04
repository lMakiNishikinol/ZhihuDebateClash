import { useEffect, useState } from 'react'
import { getRecommendedQuestions } from '@/api/recommendations/recommendationsApi'
import type {
  QuestionRecommendation,
  QuestionRecommendationResponse,
} from '@/api/recommendations/types'

const fallback: QuestionRecommendation[] = [
  '大学毕业后，应该考研还是直接工作？',
  '如何找到真正适合自己的职业方向？',
  'AI 时代，普通人最值得培养什么能力？',
  '远程工作真的比坐班更自由吗？',
].map((title) => ({ title, source: 'static', reason: '本地备用议题' }))
export function useRecommendations() {
  const [data, setData] = useState<QuestionRecommendationResponse>()
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const controller = new AbortController()
    void getRecommendedQuestions(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setData(result)
        setStatus('ready')
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus('error')
      })
    return () => controller.abort()
  }, [])
  return { items: status === 'error' ? fallback : (data?.items ?? []), status, mode: data?.mode }
}
