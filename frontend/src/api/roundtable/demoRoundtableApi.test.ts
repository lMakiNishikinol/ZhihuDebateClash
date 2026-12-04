import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { createDemoRoundtableApi } from './demoRoundtableApi'
import { isAnalysisJob, isRecommendationResult, isRoundtableAnalysis } from './validate'

/** 演示适配器在测试中不需要人为延迟。 */
const api = createDemoRoundtableApi(0)

describe('离线演示适配器', () => {
  it('推荐结果通过结构校验，且不宣称已配置 OAuth', async () => {
    const result = await api.getRecommendations(4)

    expect(isRecommendationResult(result)).toBe(true)
    expect(result.oauthAvailable).toBe(false)
    expect(result.items).toHaveLength(4)
    expect(result.mode).toBe('static')
  })

  it('分析结果通过结构校验，来源引用可解析', async () => {
    const analysis = await api.analyze({ query: '演示提问' })

    expect(isRoundtableAnalysis(analysis)).toBe(true)
    expect(analysis.topic.query).toBe('演示提问')
    expect(analysis.mode).toBe('mock')
    expect(analysis.warnings.length).toBeGreaterThan(0)
  })

  it('任务响应通过结构校验，创建时未进入终态、查询时成功', async () => {
    const created = await api.createAnalysisJob({ query: '演示提问' })
    expect(isAnalysisJob(created)).toBe(true)
    expect(created.status).toBe('running')

    const done = await api.getAnalysisJob(created.jobId)
    expect(isAnalysisJob(done)).toBe(true)
    expect(done.status).toBe('succeeded')
    expect(done.result).toBeDefined()
  })

  it('未知任务抛 ANALYSIS_JOB_NOT_FOUND', async () => {
    await expect(api.getAnalysisJob('missing')).rejects.toBeInstanceOf(ApiError)
    await expect(api.getAnalysisJob('missing')).rejects.toMatchObject({
      code: 'ANALYSIS_JOB_NOT_FOUND',
    })
  })

  it('空提问与超长提问都抛 INVALID_REQUEST', async () => {
    await expect(api.analyze({ query: '   ' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    await expect(api.analyze({ query: 'x'.repeat(301) })).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
    })
  })
})
