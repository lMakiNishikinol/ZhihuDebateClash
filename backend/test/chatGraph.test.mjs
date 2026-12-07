import test from 'node:test'
import assert from 'node:assert/strict'

// 必须在 import 之前落 env：config/env.js 在模块求值时就把 MOCK_MODE 读定了，
// 而 dotenv 不会覆盖已存在的环境变量，所以这里动态 import 才能拿到 mock 分支。
process.env.MOCK_MODE = 'true'

const { extractCitations, runKanshanChat } = await import(
  '../dist/services/chat/chatGraph.js'
)

const sources = [
  {
    id: 's1',
    title: '先工作三年再考研的回答',
    url: 'https://www.zhihu.com/answer/1',
    excerpt: '工作三年后目标更清楚，但需要付出时间成本。',
  },
  {
    id: 's2',
    title: '应届直接考研的回答',
    url: 'https://www.zhihu.com/answer/2',
    excerpt: '应届备考状态更好，方向不确定时容易读错专业。',
  },
]

function request(overrides = {}) {
  return {
    topic: '大学毕业后应该先考研还是先工作？',
    question: '这个观点的依据是什么？',
    seat: {
      viewpointId: 'v1',
      label: '先工作更稳',
      summary: '先进入职场，用三年时间确认方向，再决定是否读研。',
      subViewpoints: [{ label: '目标岗位门槛', summary: '不少岗位更看重项目经验。' }],
      sources,
    },
    ...overrides,
  }
}

test('引用只保留本桌真实存在的来源编号', () => {
  const citations = extractCitations('见 [s1] 与 [s9]，还有 [s2] 和重复的 [s1]。', sources)
  assert.deepEqual(
    citations.map((item) => item.sourceId),
    ['s1', 's2'],
  )
})

test('Mock 模式下返回带来源引用的答复', async () => {
  const reply = await runKanshanChat(request())

  assert.equal(reply.mode, 'mock')
  assert.equal(reply.grounded, true)
  assert.equal(reply.citations.length, 1)
  assert.equal(reply.citations[0]?.sourceId, 's1')
  assert.equal(reply.refusal, undefined)
  assert.match(reply.threadId, /^[0-9a-f]{16}$/)
})

test('这一桌没有来源时拒答，不编内容', async () => {
  const reply = await runKanshanChat(request({ seat: { label: '先工作更稳', summary: '暂无', sources: [] } }))

  assert.equal(reply.grounded, false)
  assert.equal(reply.citations.length, 0)
  assert.equal(reply.refusal?.reason, 'NO_SOURCE')
  assert.ok(reply.answer.length > 0)
})

test('问句过短时拒答并建议换个问法', async () => {
  const reply = await runKanshanChat(request({ question: '？' }))

  assert.equal(reply.refusal?.reason, 'TOO_VAGUE')
  assert.ok(reply.refusal.suggestions.length > 0)
})

test('缺少 seat 或 question 时抛 ZodError，交给路由层翻成 400', async () => {
  await assert.rejects(runKanshanChat({ topic: '缺字段' }), (error) => error.name === 'ZodError')
})
