import type { QuestionRecommendation } from '@/api/roundtable/types'

/**
 * 后端推荐接口完全不可用时的本地备用议题。
 *
 * 用途：后端没起或断网时，首屏仍然给出可点击的起点，而不是一个空列表。
 * 约束：
 * - 这些是**预制**议题，不是知乎热榜，必须显式标注（`reason` 已写明「本地备用」）；
 * - 不带 `url`：本地不能凭空造知乎问题链接；
 * - 点击后仍然走真实分析链路，拿不到结果就如实报错。
 */
export const FALLBACK_RECOMMENDATIONS: readonly QuestionRecommendation[] = [
  {
    title: '大学毕业后，应该考研还是直接工作？',
    summary: '学历门槛、实践经验与个人条件，是讨论最集中的三个角度。',
    source: 'static',
    reason: '本地备用议题（非实时）',
  },
  {
    title: '如何找到真正适合自己的职业方向？',
    summary: '先行动再校准，还是先规划再行动，回答分歧很大。',
    source: 'static',
    reason: '本地备用议题（非实时）',
  },
  {
    title: 'AI 时代，普通人最值得培养什么能力？',
    summary: '从提问能力到跨领域迁移，不同答主给出了各自的答案。',
    source: 'static',
    reason: '本地备用议题（非实时）',
  },
  {
    title: '远程工作真的比坐班更自由吗？',
    source: 'static',
    reason: '本地备用议题（非实时）',
  },
] as const
