import type {
  Discussion,
  Edge,
  HealthResponse,
  Perspective,
  Source,
  Topic,
  TopicListResponse,
} from './types'

/**
 * 演示数据。
 *
 * 全部内容为人工编写的示例，不是真实知乎内容：
 * - 链接中的问题编号以连续 0 开头，明确是占位地址，演示前必须替换；
 * - 观点分别标了 `human`（人工归纳）、`ai`（AI 归纳）与 `summary`（原摘要），
 *   与每条观点的实际来源方式一致，不做统一化处理；
 * - 每条 `sourceIds` 都能在同一次响应的 `sources` 中找到。
 *
 * 该文件是运行时数据（演示模式默认开启），不是测试替身；
 * 任何展示这些数据的位置都必须带 `dataOrigin: 'preset'` 标注。
 */

const PRESET_TOPICS: Topic[] = [
  {
    id: 'demo-ai-junior-dev',
    title: 'AI 编程助手普及后，初级开发者还需要从零写业务代码吗？',
    url: 'https://www.zhihu.com/question/0000000001',
    type: 'question',
  },
  {
    id: 'demo-remote-work',
    title: '远程办公三年之后，效率与协作哪个变化更大？',
    url: 'https://www.zhihu.com/question/0000000002',
    type: 'question',
  },
  {
    id: 'demo-deep-reading',
    title: '短视频时代还值得坚持做深度阅读吗？',
    url: 'https://www.zhihu.com/question/0000000003',
    type: 'question',
  },
]

const SHARED_NOTICE =
  '预制演示内容：观点为人工归纳、AI 归纳与原摘要的混合示例；链接为占位地址，正式演示前须替换为已核对来源。'

const AI_SOURCES: Source[] = [
  {
    id: 's-ai-1',
    url: 'https://www.zhihu.com/question/0000000001/answer/0000000011',
    summary: '示例摘要：认为工具降低了实现门槛，但需求拆解与验证成本没有同步下降。',
  },
  {
    id: 's-ai-2',
    url: 'https://www.zhihu.com/question/0000000001/answer/0000000012',
    summary: '示例摘要：认为初级岗位的产出结构会变化，重复实现类工作最先被替代。',
  },
]

const REMOTE_SOURCES: Source[] = [
  {
    id: 's-remote-1',
    url: 'https://www.zhihu.com/question/0000000002/answer/0000000021',
    summary: '示例摘要：认为异步沟通提高了专注时间，但跨团队对齐成本上升。',
  },
]

const READING_SOURCES: Source[] = [
  {
    id: 's-reading-1',
    url: 'https://www.zhihu.com/question/0000000003/answer/0000000031',
    summary: '示例摘要：认为深度阅读的价值在于构建稳定框架，而不是信息数量。',
  },
]

const PERSPECTIVES_BY_TOPIC: Record<string, Perspective[]> = {
  'demo-ai-junior-dev': [
    {
      id: 'p-ai-1',
      label: '门槛下降，判断力变贵',
      text: '实现成本被工具压低的同一时间，判断「该不该这么做」的成本相对上升。',
      sourceIds: ['s-ai-1'],
      origin: 'human',
      uncertainty: null,
    },
    {
      id: 'p-ai-2',
      label: '岗位结构变化而非消失',
      text: '重复实现类工作最先被替代，岗位数量与岗位内容需要分开讨论。',
      sourceIds: ['s-ai-2'],
      origin: 'human',
      uncertainty: '该观点依据的回答只覆盖了部分行业样本，样本代表性未核实。',
    },
    {
      id: 'p-ai-3',
      label: '验证成本被低估',
      text: '生成速度提升后，人工验证成为新的瓶颈，这部分成本通常不计入工具收益。',
      sourceIds: ['s-ai-1', 's-ai-2'],
      origin: 'ai',
      uncertainty: '该归纳由 AI 从两条摘要中合并得到，尚未逐条回原文核对。',
    },
  ],
  'demo-remote-work': [
    {
      id: 'p-remote-1',
      label: '专注时间增加',
      text: '异步沟通减少了打断，长时段专注时间明显变多。',
      sourceIds: ['s-remote-1'],
      origin: 'human',
      uncertainty: null,
    },
    {
      id: 'p-remote-2',
      label: '对齐成本上升',
      text: '跨时区与跨团队的信息同步依赖文档，隐性知识传递更容易丢失。',
      sourceIds: ['s-remote-1'],
      origin: 'summary',
      uncertainty: '原始摘要只提到沟通方式变化，未给出可量化的协作成本数据。',
    },
  ],
  'demo-deep-reading': [
    {
      id: 'p-reading-1',
      label: '框架价值而非数量',
      text: '深度阅读的收益来自形成稳定框架，单位时间的信息量不是主要指标。',
      sourceIds: ['s-reading-1'],
      origin: 'human',
      uncertainty: null,
    },
  ],
}

/** 每个议题只挂自己用到的来源，避免把别的议题的来源混进同一次响应。 */
const SOURCES_BY_TOPIC: Record<string, Source[]> = {
  'demo-ai-junior-dev': AI_SOURCES,
  'demo-remote-work': REMOTE_SOURCES,
  'demo-deep-reading': READING_SOURCES,
}

/**
 * 观点关系图的边。
 *
 * `edges` 不在冻结的接口契约内，属于前端提案；
 * 这里保留一条已核实与一条推断关系，用于验证「推断必须标不确定」的展示要求。
 */
const EDGES_BY_TOPIC: Record<string, Edge[]> = {
  'demo-ai-junior-dev': [
    {
      from: 'p-ai-1',
      to: 'p-ai-3',
      relation: 'support',
      sourceIds: ['s-ai-1'],
      verificationStatus: 'verified',
    },
    {
      from: 'p-ai-2',
      to: 'p-ai-3',
      relation: 'refine',
      sourceIds: [],
      verificationStatus: 'inferred',
    },
  ],
  'demo-remote-work': [
    {
      from: 'p-remote-1',
      to: 'p-remote-2',
      relation: 'challenge',
      sourceIds: [],
      verificationStatus: 'inferred',
    },
  ],
  'demo-deep-reading': [],
}

function findTopic(topicId: string): Topic | undefined {
  return PRESET_TOPICS.find((topic) => topic.id === topicId)
}

function buildDiscussion(topic: Topic): Discussion {
  return {
    topic,
    dataOrigin: 'preset',
    sources: SOURCES_BY_TOPIC[topic.id] ?? [],
    perspectives: PERSPECTIVES_BY_TOPIC[topic.id] ?? [],
    edges: EDGES_BY_TOPIC[topic.id] ?? [],
    notice: SHARED_NOTICE,
  }
}

/** 按议题 ID 取一条演示讨论；不存在时返回 `undefined`。 */
export function getDemoDiscussion(topicId: string): Discussion | undefined {
  const topic = findTopic(topicId)
  return topic ? buildDiscussion(topic) : undefined
}

/** 演示适配器读取预制议题时返回的列表结构。 */
export const demoPresetsResponse: TopicListResponse = {
  items: PRESET_TOPICS,
  dataOrigin: 'preset',
}

/** 演示适配器读取健康检查时返回的结构。 */
export const demoHealthResponse: HealthResponse = { status: 'ok' }
