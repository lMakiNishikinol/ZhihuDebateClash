// Mirrors backend/src/schemas/roundtable.ts and services/analysisJobService.ts.
export interface AnalyzeRequest {
  query: string
  retrievalBudget?: number
  /** @deprecated Backend compatibility only; use retrievalBudget. */
  limit?: number
}
export interface Source {
  id: string
  title: string
  author?: string
  url: string
  excerpt: string
  contentType?: string
  publishedAt?: string
  voteUpCount?: number
  favoriteCount?: number
  authorityLevel?: number
  rankingScore?: number
}
export interface Argument {
  text: string
  sourceIds: string[]
}
export interface SubViewpoint {
  id: string
  label: string
  summary: string
  arguments: Argument[]
  conditions: string[]
  risks: string[]
  sourceIds: string[]
  confidence: number
}
export interface Viewpoint {
  id: string
  label: string
  summary: string
  subViewpoints: SubViewpoint[]
  sourceIds: string[]
  confidence: number
}
export interface RoundtableAnalysis {
  sessionId: string
  mode: 'mock' | 'live' | 'fallback'
  topic: { query: string }
  summary: string
  viewpoints: Viewpoint[]
  sources: Source[]
  warnings: string[]
  retrieval: { requestedBudget: number; collectedSources: number; providerLimitApplied: boolean }
  generatedAt: string
}
export type AnalysisStage = 'queued' | 'searching' | 'collecting_answers' | 'analyzing'
export interface AnalysisJob {
  jobId: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  query: string
  retrievalBudget: number
  progress: { stage: AnalysisStage; collectedSources: number; targetSources: number }
  result?: RoundtableAnalysis
  error?: { code: string; message: string }
  createdAt: string
  updatedAt: string
}
