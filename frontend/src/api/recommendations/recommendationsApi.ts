import { apiClient } from '@/api/apiClient'
import type { QuestionRecommendationResponse } from './types'

export async function getRecommendedQuestions(signal?: AbortSignal) {
  const { data } = await apiClient.get<QuestionRecommendationResponse>(
    '/recommendations/questions',
    { params: { limit: 4 }, signal },
  )
  return data
}
