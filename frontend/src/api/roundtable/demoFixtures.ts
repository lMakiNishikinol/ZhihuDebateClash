import type {
  AnalysisJobDTO,
  HealthDTO,
  RecommendationResultDTO,
  RoundtableAnalysisDTO,
} from './types'

/**
 * 离线演示数据（后端结构）。
 *
 * 用途：后端未启动或不想依赖后端时，让前端仍能跑通「推荐问题 → 分析 → 观点/来源」。
 * 约束：
 * - 结构与 `backend/src/schemas/roundtable.ts` 保持一致，否则演示态和真实态会分叉；
 * - 所有内容都是人工编写的示例，`mode: 'mock'`，并在 `warnings` 里显式说明；
 * - 链接指向占位问题编号（连续 0 开头），不能当成真实知乎内容。
 */

const DEMO_WARNING = '当前为前端离线演示数据，不是后端或知乎的真实内容。'

const DEMO_SOURCES = [
  {
    id: 'src-1',
    title: '示例来源：考研究竟解决了什么问题',
    url: 'https://www.zhihu.com/question/0000000001/answer/0000000011',
    excerpt: '示例摘要：读研的收益主要取决于目标岗位是否需要更高学历门槛，而不是学历本身。',
    contentType: 'answer',
    voteUpCount: 1200,
    authorityLevel: 2,
  },
  {
    id: 'src-2',
    title: '示例来源：先工作两年再回炉的路径',
    url: 'https://www.zhihu.com/question/0000000002/answer/0000000021',
    excerpt: '示例摘要：带着具体问题回学校，学习效率与选题质量通常更高。',
    contentType: 'answer',
    voteUpCount: 860,
    authorityLevel: 1,
  },
  {
    id: 'src-3',
    title: '示例来源：专业与行业的错配',
    url: 'https://www.zhihu.com/question/0000000003/answer/0000000031',
    excerpt: '示例摘要：部分专业的本科培养与岗位需求错配，读研能缓解但不能根本解决。',
    contentType: 'article',
    voteUpCount: 430,
    authorityLevel: 2,
  },
]

export const demoHealth: HealthDTO = {
  ok: true,
  version: '0.1.0-frontend-demo',
  mockMode: true,
  stateStore: 'memory',
  jobRecovery: 'none',
}

export const demoRecommendations: RecommendationResultDTO = {
  mode: 'static',
  personalized: false,
  oauthAvailable: false,
  fallbackReason: 'frontend_demo_mode',
  items: [
    { title: '大学毕业后应该考研还是工作？', source: 'static', reason: '演示问题（职业选择）' },
    { title: '远程办公真的比坐班更自由吗？', source: 'static', reason: '演示问题（工作方式）' },
    {
      title: 'AI 时代普通人最值得培养什么能力？',
      source: 'static',
      reason: '演示问题（能力成长）',
    },
    { title: '短视频时代还值得坚持深度阅读吗？', source: 'static', reason: '演示问题（阅读习惯）' },
    { title: '年轻人该不该存钱？', source: 'static', reason: '演示问题（消费观念）' },
    { title: '第一份工作更该看重什么？', source: 'static', reason: '演示问题（求职决策）' },
  ],
  generatedAt: '2026-12-04T00:00:00.000Z',
}

/** 按提问文本生成一份演示分析结果。 */
export function buildDemoAnalysis(query: string): RoundtableAnalysisDTO {
  return {
    sessionId: 'demo-session',
    mode: 'mock',
    topic: { query },
    summary:
      '围绕这个问题，来源大致分成两种取向：一种认为应当先补齐学历与知识门槛，另一种认为应当先用真实岗位反馈校准方向。两种取向适用的前提不同，没有单一结论。',
    viewpoints: [
      {
        id: 'vp-1',
        label: '先补齐门槛再进入',
        summary: '当目标岗位把学历作为硬性筛选条件时，先读研能直接解除这个限制。',
        sourceIds: ['src-1', 'src-3'],
        confidence: 0.72,
        subViewpoints: [
          {
            id: 'vp-1-1',
            label: '学历是筛选器而非能力证明',
            summary: '在简历筛选阶段，学历先于能力发挥作用，这是读研最直接的收益。',
            arguments: [
              { text: '部分岗位在 JD 中直接写明学历下限。', sourceIds: ['src-1'] },
              {
                text: '专业与岗位需求错配时，转专业式读研比原专业就业更省时间。',
                sourceIds: ['src-3'],
              },
            ],
            conditions: ['目标岗位确实设置了学历硬门槛'],
            risks: ['把读研当成延迟做决定的避难所'],
            sourceIds: ['src-1', 'src-3'],
            confidence: 0.68,
          },
        ],
      },
      {
        id: 'vp-2',
        label: '先工作再用真实问题回炉',
        summary: '工作两年后再决定是否深造，能把读研变成解决问题的手段而不是目的。',
        sourceIds: ['src-2'],
        confidence: 0.61,
        subViewpoints: [
          {
            id: 'vp-2-1',
            label: '带着问题学习效率更高',
            summary: '有具体工作场景后，选题与研究方向的判断质量明显更高。',
            arguments: [{ text: '来自工作的真实问题会缩小研究范围。', sourceIds: ['src-2'] }],
            conditions: ['当前岗位能提供可迁移的方法积累'],
            risks: ['工作节奏挤占备考时间'],
            sourceIds: ['src-2'],
            confidence: 0.58,
          },
        ],
      },
    ],
    sources: DEMO_SOURCES,
    warnings: [DEMO_WARNING, '演示数据只有 3 条来源，不代表真实检索规模。'],
    retrieval: {
      requestedBudget: 30,
      collectedSources: DEMO_SOURCES.length,
      providerLimitApplied: false,
    },
    generatedAt: '2026-12-04T00:00:00.000Z',
  }
}

/** 演示模式下创建任务的响应：直接进入「整理观点」阶段。 */
export function buildDemoQueuedJob(query: string): AnalysisJobDTO {
  return {
    jobId: 'demo-job',
    status: 'running',
    query,
    retrievalBudget: 30,
    progress: { stage: 'analyzing', collectedSources: DEMO_SOURCES.length, targetSources: 30 },
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:01.000Z',
  }
}

/** 演示模式下查询任务的响应：立即成功并返回分析结果。 */
export function buildDemoSucceededJob(query: string): AnalysisJobDTO {
  return {
    jobId: 'demo-job',
    status: 'succeeded',
    query,
    retrievalBudget: 30,
    progress: { stage: 'analyzing', collectedSources: DEMO_SOURCES.length, targetSources: 30 },
    result: buildDemoAnalysis(query),
    createdAt: '2026-12-04T00:00:00.000Z',
    updatedAt: '2026-12-04T00:00:02.000Z',
  }
}
