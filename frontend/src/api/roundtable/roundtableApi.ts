import { apiClient } from '@/api/apiClient'
import type { AnalysisJob } from './types'

export async function createAnalysisJob(query: string, signal?: AbortSignal, retrievalBudget = 30) {
  const { data } = await apiClient.post<AnalysisJob>(
    '/roundtables/analyze/jobs',
    { query, retrievalBudget },
    { signal },
  )
  return data
}
export async function getAnalysisJob(jobId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get<AnalysisJob>(
    `/roundtables/analyze/jobs/${encodeURIComponent(jobId)}`,
    { signal },
  )
  return data
}
