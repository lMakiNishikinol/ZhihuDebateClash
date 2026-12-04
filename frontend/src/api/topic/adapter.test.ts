import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import type {
  AnalysisJobDTO,
  RecommendationResultDTO,
  RoundtableAnalysisDTO,
  RoundtableApi,
} from '@/api/roundtable/types'
import { createTopicApi, mapRecommendations } from './adapter'

const QUERY = '大学毕业后应该考研还是工作？'

function baseAnalysis(overrides: Partial<RoundtableAnalysisDTO> = {}): RoundtableAnalysisDTO {
  return {
    sessionId: 'session-1',
    mode: 'live',
    topic: { query: QUERY },
    summary: '两种取向并存。',
    viewpoints: [
      {
        id: 'vp-1',
        label: '先补齐门槛',
        summary: '学历是筛选器。',
        subViewpoints: [],
        sourceIds: ['src-1'],
        confidence: 0.9,
      },
      {
        id: 'vp-2',
        label: '先工作再回炉',
        summary: '带着问题学习。',
        subViewpoints: [],
        sourceIds: ['src-1'],
        confidence: 0.4,
      },
    ],
    sources: [
      {
        id: 'src-1',
        title: '示例来源',
        url: 'https://www.zhihu.com/question/0000000001/answer/11',
        excerpt: '示例摘要。',
      },
    ],
    warnings: ['示例警告'],
    retrieval: { requestedBudget: 30, collectedSources: 1, providerLimitApplied: false },
    generatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  }
}

function job(overrides: Partial<AnalysisJobDTO>): AnalysisJobDTO {
  return {
    jobId: 'job-1',
    status: 'running',
    query: QUERY,
    retrievalBudget: 30,
    progress: { stage: 'searching', collectedSources: 0, targetSources: 30 },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:01.000Z',
    ...overrides,
  }
}

function createFakeApi(options: {
  polls: AnalysisJobDTO[]
  created?: AnalysisJobDTO
}): RoundtableApi {
  let index = 0

  return {
    getHealth: async () => ({
      ok: true,
      version: 'test',
      mockMode: false,
      stateStore: 'memory',
      jobRecovery: 'none',
    }),
    getRecommendations: async (limit: number) => ({
      mode: 'hot',
      personalized: false,
      oauthAvailable: false,
      items: [{ title: `问题 ${limit}`, source: 'zhihu_hot', reason: '热榜' }],
      generatedAt: '2026-12-04T00:00:00.000Z',
    }),
    analyze: async () => baseAnalysis(),
    createAnalysisJob: async () => options.created ?? job({}),
    getAnalysisJob: async () => {
      const next = options.polls[index] ?? options.polls[options.polls.length - 1]
      index += 1
      if (!next) throw new ApiError('ANALYSIS_JOB_NOT_FOUND', '任务不存在。')
      return next
    },
  }
}

describe('推荐问题映射', () => {
  const cases: Array<[RecommendationResultDTO['mode'], string]> = [
    ['hot', 'live'],
    ['personalized', 'live'],
    ['cached_hot', 'cache'],
    ['static', 'preset'],
  ]

  for (const [mode, origin] of cases) {
    it(`推荐模式 ${mode} 映射为来源 ${origin}`, () => {
      const mapped = mapRecommendations({
        mode,
        personalized: mode === 'personalized',
        oauthAvailable: false,
        items: [{ title: QUERY, source: 'zhihu_hot', reason: '热榜' }],
        generatedAt: '2026-12-04T00:00:00.000Z',
      })

      expect(mapped.origin).toBe(origin)
      expect(mapped.oauthAvailable).toBe(false)
    })
  }

  it('议题 id 是 URL 编码后的提问文本，可安全放进路由', () => {
    const mapped = mapRecommendations({
      mode: 'hot',
      personalized: false,
      oauthAvailable: true,
      items: [{ title: '含有 / 与 ? 的提问', source: 'zhihu_hot', reason: '热榜' }],
      generatedAt: '2026-12-04T00:00:00.000Z',
    })

    const [topic] = mapped.topics
    expect(topic?.id).toBe(encodeURIComponent('含有 / 与 ? 的提问'))
    expect(topic?.id).not.toContain('/')
    expect(decodeURIComponent(topic?.id ?? '')).toBe('含有 / 与 ? 的提问')
    expect(mapped.oauthAvailable).toBe(true)
  })
})

describe('分析任务轮询', () => {
  const api = createTopicApi

  it('轮询到 succeeded 后返回映射结果', async () => {
    const fake = createFakeApi({
      polls: [job({ status: 'running' }), job({ status: 'succeeded', result: baseAnalysis() })],
    })
    const topicApi = api(fake, { pollIntervalMs: 0 })

    const discussion = await topicApi.analyzeTopic(QUERY)

    expect(discussion.dataOrigin).toBe('live')
    expect(discussion.topic.title).toBe(QUERY)
    expect(discussion.sources).toHaveLength(1)
    expect(discussion.sources[0]?.summary).toBe('示例摘要。')
    expect(discussion.perspectives.map((item) => item.label)).toEqual([
      '先补齐门槛',
      '先工作再回炉',
    ])
    // 后端只做 AI 归纳，来源标注不能写成人工。
    expect(discussion.perspectives.every((item) => item.origin === 'ai')).toBe(true)
    // 后端不提供观点关系，不能凭空造边。
    expect(discussion.edges).toEqual([])
    expect(discussion.notice).toContain('示例警告')
  })

  it('低置信度观点给出不确定说明，高置信度不给', async () => {
    const fake = createFakeApi({ polls: [job({ status: 'succeeded', result: baseAnalysis() })] })
    const discussion = await api(fake, { pollIntervalMs: 0 }).analyzeTopic(QUERY)

    const [confident, unsure] = discussion.perspectives
    expect(confident?.uncertainty).toBeNull()
    expect(unsure?.uncertainty).toContain('把握')
    expect(unsure?.uncertainty).toContain('不是事实正确率')
  })

  it('mock 模式标记为演示数据，fallback 标记为缓存', async () => {
    const mockFake = createFakeApi({
      polls: [job({ status: 'succeeded', result: baseAnalysis({ mode: 'mock' }) })],
    })
    await expect(api(mockFake, { pollIntervalMs: 0 }).analyzeTopic(QUERY)).resolves.toMatchObject({
      dataOrigin: 'preset',
    })

    const fallbackFake = createFakeApi({
      polls: [job({ status: 'succeeded', result: baseAnalysis({ mode: 'fallback' }) })],
    })
    await expect(
      api(fallbackFake, { pollIntervalMs: 0 }).analyzeTopic(QUERY),
    ).resolves.toMatchObject({ dataOrigin: 'cache' })
  })

  it('任务失败时抛出后端错误码', async () => {
    const fake = createFakeApi({
      polls: [
        job({
          status: 'failed',
          error: { code: 'ANALYSIS_JOB_INTERRUPTED', message: '服务重启导致中断。' },
        }),
      ],
    })

    await expect(api(fake, { pollIntervalMs: 0 }).analyzeTopic(QUERY)).rejects.toMatchObject({
      code: 'ANALYSIS_JOB_INTERRUPTED',
    })
  })

  it('任务返回未知错误码时回退到 INTERNAL_ERROR', async () => {
    const fake = createFakeApi({
      polls: [job({ status: 'failed', error: { code: 'SOMETHING_NEW', message: '未知失败。' } })],
    })

    await expect(api(fake, { pollIntervalMs: 0 }).analyzeTopic(QUERY)).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
    })
  })

  it('一直不进入终态时按超时失败，不会无限轮询', async () => {
    const fake = createFakeApi({ polls: [job({ status: 'running' })] })

    await expect(
      api(fake, { pollIntervalMs: 0, maxPollAttempts: 5 }).analyzeTopic(QUERY),
    ).rejects.toMatchObject({ code: 'ANALYSIS_JOB_TIMEOUT' })
  })

  it('取消信号会中断等待', async () => {
    const fake = createFakeApi({ polls: [job({ status: 'running' })] })
    const topicApi = api(fake, { pollIntervalMs: 0 })
    const controller = new AbortController()
    controller.abort()

    await expect(topicApi.analyzeTopic(QUERY, { signal: controller.signal })).rejects.toMatchObject(
      { code: 'REQUEST_CANCELLED' },
    )
  })

  it('缺少提问内容时直接报输入错误，不发请求', async () => {
    const fake = createFakeApi({ polls: [] })

    await expect(api(fake, { pollIntervalMs: 0 }).analyzeTopic('   ')).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
    })
  })
})

describe('推荐接口参数', () => {
  it('limit 透传给后端适配器', async () => {
    const fake = createFakeApi({ polls: [] })
    const topicApi = createTopicApi(fake, { pollIntervalMs: 0 })

    const mapped = await topicApi.getRecommendedTopics({ limit: 3 })

    expect(mapped.topics[0]?.title).toBe('问题 3')
  })
})
