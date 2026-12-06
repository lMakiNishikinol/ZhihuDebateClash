import { z } from 'zod'

const AnalyzeRequestInputSchema = z.object({
  query: z.string().trim().min(1, 'query 不能为空').max(300, 'query 不能超过 300 个字符'),
  retrievalBudget: z.coerce.number().int().min(1).max(200).optional(),
  /** @deprecated 使用 retrievalBudget。保留用于兼容旧版前端。 */
  limit: z.coerce.number().int().min(1).max(10).optional(),
})

export const AnalyzeRequestSchema = AnalyzeRequestInputSchema.transform(({ query, retrievalBudget, limit }) => ({
  query,
  retrievalBudget: retrievalBudget ?? limit ?? 30,
}))

export const SourceSchema = z.object({
  id: z.string(),
  title: z.string(),
  author: z.string().optional(),
  url: z.string().url(),
  excerpt: z.string(),
  contentType: z.string().optional(),
  publishedAt: z.string().datetime().optional(),
  commentCount: z.number().nonnegative().optional(),
  voteUpCount: z.number().nonnegative().optional(),
  favoriteCount: z.number().nonnegative().optional(),
  authorityLevel: z.number().min(0).max(4).optional(),
  rankingScore: z.number().nonnegative().optional(),
})

export const ArgumentSchema = z.object({
  text: z.string(),
  sourceIds: z.array(z.string()),
})

export const SubViewpointSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string(),
  arguments: z.array(ArgumentSchema),
  conditions: z.array(z.string()),
  risks: z.array(z.string()),
  sourceIds: z.array(z.string()),
  confidence: z.number().min(0).max(1),
})

export const ViewpointSchema = z.object({
  id: z.string(),
  label: z.string(),
  summary: z.string(),
  subViewpoints: z.array(SubViewpointSchema),
  sourceIds: z.array(z.string()),
  confidence: z.number().min(0).max(1),
})

export const AiAnalysisSchema = z.object({
  summary: z.string().trim().min(1).max(500),
  viewpoints: z.array(ViewpointSchema).min(1),
})

export const RoundtableAnalysisSchema = z.object({
  sessionId: z.string(),
  mode: z.enum(['mock', 'live', 'fallback']),
  topic: z.object({ query: z.string() }),
  summary: z.string(),
  viewpoints: z.array(ViewpointSchema),
  sources: z.array(SourceSchema),
  warnings: z.array(z.string()),
  retrieval: z.object({
    requestedBudget: z.number().int().positive(),
    collectedSources: z.number().int().nonnegative(),
    providerLimitApplied: z.boolean(),
  }),
  generatedAt: z.string().datetime(),
})

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>
export type AiAnalysis = z.infer<typeof AiAnalysisSchema>
export type RoundtableAnalysis = z.infer<typeof RoundtableAnalysisSchema>
