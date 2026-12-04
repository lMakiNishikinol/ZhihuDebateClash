// Mirrors backend/src/services/recommendationService.ts.
export interface QuestionRecommendation {
  title: string
  url?: string
  summary?: string
  thumbnailUrl?: string
  source: 'zhihu_hot' | 'static'
  reason: string
}
export interface QuestionRecommendationResponse {
  mode: 'personalized' | 'hot' | 'cached_hot' | 'static'
  personalized: boolean
  oauthAvailable: boolean
  fallbackReason?: string
  items: QuestionRecommendation[]
  generatedAt: string
}
