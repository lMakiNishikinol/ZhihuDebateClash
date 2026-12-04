/**
 * 页面开发用的固定样例数据，结构与后端真实返回一致。
 *
 * 用途：XP 不需要启动后端、不需要等待 AI 分析，就能开发组件。
 * 注意：这是「视图输入」的样例，字段必须与 @/api/roundtable/types 保持一致；
 * 后端契约变化时这里要同步更新。
 */
import type { QuestionRecommendationResponse, RoundtableAnalysis } from '@/api/roundtable/types'

/** 固定的推荐问题样例，覆盖 hot 与 static 两种 source，含缺失 thumbnailUrl 的项 */
export const mockRecommendations: QuestionRecommendationResponse = {
  mode: 'hot',
  personalized: false,
  oauthAvailable: false,
  fallbackReason: 'oauth_not_configured',
  items: [
    {
      title: '大学毕业后，应该考研还是直接工作？',
      url: 'https://www.zhihu.com/question/4000000000000001',
      summary: '学历门槛、实践经验与个人条件，是讨论最集中的三个角度。',
      thumbnailUrl: 'https://pic1.zhimg.com/example-1.jpg',
      source: 'zhihu_hot',
      reason: '来自知乎热榜',
    },
    {
      title: '如何找到真正适合自己的职业方向？',
      url: 'https://www.zhihu.com/question/4000000000000002',
      summary: '先行动再校准，还是先规划再行动，回答分歧很大。',
      source: 'zhihu_hot',
      reason: '来自知乎热榜',
    },
    {
      title: 'AI 时代，普通人最值得培养什么能力？',
      url: 'https://www.zhihu.com/question/4000000000000003',
      summary: '从提问能力到跨领域迁移，不同答主给出了各自的答案。',
      source: 'zhihu_hot',
      reason: '来自知乎热榜',
    },
    {
      title: '远程工作真的比坐班更自由吗？',
      // 故意留空 url 与 thumbnailUrl：后端 static 兜底项可能没有这两个字段
      source: 'static',
      reason: '热门讨论示例',
    },
  ],
  generatedAt: '2026-12-04T10:00:00.000Z',
}

/**
 * 固定的分析结果样例。覆盖了这些渲染分支：
 * - 3 个大观点，配色分别落到 primary / secondary / tertiary
 * - v1 有 1 个子观点、1 条论据、1 条来源
 * - v2 有 2 条论据，其中第 2 条引用了不存在的 s9，用于开发「依据待补充」
 * - v3 有 2 个适用条件、1 条风险
 * - retrieval 故意为 3/30，用于开发「来源少于预算」的提示
 */
export const mockAnalysis: RoundtableAnalysis = {
  sessionId: 'mock_fixture_0001',
  mode: 'mock',
  topic: { query: '大学毕业后应该考研还是工作？' },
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
          arguments: [
            { text: '实际工作经历能帮助确认职业方向。', sourceIds: ['s2'] },
            // 引用了一个不存在的来源，用于开发缺失依据的降级展示
            { text: '也有些回答提到，行业景气度会明显影响这个选择。', sourceIds: ['s9'] },
          ],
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
          arguments: [
            {
              text: '需要把个人目标、经济条件和行业要求放在一起比较。',
              sourceIds: ['s3'],
            },
          ],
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
      url: 'https://www.zhihu.com/question/4000000000000001',
      excerpt: '示例摘要：部分岗位存在学历筛选要求。',
      contentType: 'Answer',
    },
    {
      id: 's2',
      title: '先工作再判断方向示例',
      author: 'Mock 来源',
      url: 'https://www.zhihu.com/question/4000000000000002',
      excerpt: '示例摘要：工作经历能帮助确认职业方向。',
      contentType: 'Answer',
    },
    {
      id: 's3',
      title: '结合个人条件做选择示例',
      author: 'Mock 来源',
      url: 'https://www.zhihu.com/question/4000000000000003',
      excerpt: '示例摘要：专业、目标岗位和家庭条件都会影响选择。',
      contentType: 'Answer',
    },
  ],
  warnings: ['当前为 Mock 数据，尚未接入知乎和 AI 实时分析。'],
  retrieval: {
    requestedBudget: 30,
    collectedSources: 3,
    providerLimitApplied: true,
  },
  generatedAt: '2026-12-04T10:00:00.000Z',
}
