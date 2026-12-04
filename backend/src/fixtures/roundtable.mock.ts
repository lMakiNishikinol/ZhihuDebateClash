import type { AnalyzeRequest } from '../schemas/roundtable.js'
import type { RoundtableAnalysis } from '../schemas/roundtable.js'

export function buildMockAnalysis({ query, retrievalBudget }: AnalyzeRequest): RoundtableAnalysis {
  return {
    sessionId: `mock_${Date.now()}`,
    mode: 'mock',
    topic: { query },
    summary: '这个问题可以从目标行业、实践经验和个人条件三个角度继续判断。',
    viewpoints: [
      {
        id: 'v1',
        label: '优先考研',
        summary: '如果目标岗位存在学历门槛，考研可能带来更多选择。',
        subViewpoints: [
          {
            id: 'sv1',
            label: '学历门槛',
            summary: '部分岗位会把学历作为筛选条件。',
            arguments: [{ text: '部分岗位会把学历作为筛选条件。', sourceIds: ['s1'] }],
            conditions: ['目标行业重视学历'],
            risks: ['投入时间较长'],
            sourceIds: ['s1'],
            confidence: 0.82,
          },
        ],
        sourceIds: ['s1'],
        confidence: 0.82,
      },
      {
        id: 'v2',
        label: '先工作',
        summary: '先积累工作经验，可以帮助自己更准确地判断下一步。',
        subViewpoints: [
          {
            id: 'sv2',
            label: '实践反馈',
            summary: '实际工作经历能帮助确认职业方向。',
            arguments: [{ text: '实际工作经历能帮助确认职业方向。', sourceIds: ['s2'] }],
            conditions: ['暂时没有明确的深造目标'],
            risks: ['之后再备考的时间成本可能增加'],
            sourceIds: ['s2'],
            confidence: 0.76,
          },
        ],
        sourceIds: ['s2'],
        confidence: 0.76,
      },
      {
        id: 'v3',
        label: '视情况',
        summary: '专业、目标岗位和家庭条件不同，选择不应被简化成单一答案。',
        subViewpoints: [
          {
            id: 'sv3',
            label: '个人条件',
            summary: '需要把个人目标、经济条件和行业要求放在一起比较。',
            arguments: [{ text: '需要把个人目标、经济条件和行业要求放在一起比较。', sourceIds: ['s3'] }],
            conditions: ['目标行业要求不同', '个人资源和风险承受能力不同'],
            risks: ['缺少具体信息时容易被单一经验带偏'],
            sourceIds: ['s3'],
            confidence: 0.88,
          },
        ],
        sourceIds: ['s3'],
        confidence: 0.88,
      },
    ],
    sources: [
      {
        id: 's1',
        title: '学历与岗位选择示例',
        author: 'Mock 来源',
        url: 'https://www.zhihu.com/',
        excerpt: '示例摘要：部分岗位存在学历筛选要求。',
        contentType: 'Answer',
      },
      {
        id: 's2',
        title: '先工作再判断方向示例',
        author: 'Mock 来源',
        url: 'https://www.zhihu.com/',
        excerpt: '示例摘要：工作经历能帮助确认职业方向。',
        contentType: 'Answer',
      },
      {
        id: 's3',
        title: '结合个人条件做选择示例',
        author: 'Mock 来源',
        url: 'https://www.zhihu.com/',
        excerpt: '示例摘要：专业、目标岗位和家庭条件都会影响选择。',
        contentType: 'Answer',
      },
    ],
    warnings: ['当前为 Mock 数据，尚未接入知乎和 AI 实时分析。'],
    retrieval: {
      requestedBudget: retrievalBudget,
      collectedSources: 3,
      providerLimitApplied: retrievalBudget > 10,
    },
    generatedAt: new Date().toISOString(),
  }
}
