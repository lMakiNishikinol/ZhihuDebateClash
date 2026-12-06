import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { performance } from 'node:perf_hooks'

// Local HTTP doubles only. Never load another checkout's .env or use a real API credential.
let fixture
const calls = []
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  const call = {
    path: url.pathname,
    params: Object.fromEntries(url.searchParams),
    started: performance.now(),
  }
  calls.push(call)
  const json = (status, body) => {
    call.finished = performance.now()
    call.status = status
    res.writeHead(status, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  if (url.pathname.endsWith('/zhihu_search')) {
    fixture.searchParams = call.params
    return json(200, { Code: 0, Data: { Items: fixture.search } })
  }
  if (url.pathname.endsWith('/question_answers')) {
    const page = fixture.page(
      call.params.QuestionUrl,
      Number(call.params.Offset),
      Number(call.params.Limit),
    )
    if (page.status === 429) res.setHeader('Retry-After', '60')
    return json(
      page.status ?? 200,
      page.body ?? { Code: 0, Data: { Items: page.items, Paging: page.paging } },
    )
  }
  if (url.pathname === '/v1/chat/completions') {
    const chunks = []
    for await (const chunk of req) chunks.push(chunk)
    const body = JSON.parse(Buffer.concat(chunks).toString())
    fixture.aiRequests = (fixture.aiRequests ?? 0) + 1
    fixture.prompt = body.messages.find((message) => message.role === 'user').content
    const ids = [...new Set([...fixture.prompt.matchAll(/\[(s\d+)\]/g)].map((match) => match[1]))]
    const analysis = {
      summary: '仅用于本地检索回归的 AI 响应替身。',
      viewpoints: [
        {
          id: 'v1',
          label: '测试观点',
          summary: '校验检索来源能够继续进入现有分析流程。',
          sourceIds: ids,
          confidence: 0.5,
          subViewpoints: [
            {
              id: 'sv1',
              label: '测试子观点',
              summary: '不代表真实知乎数据或真实模型生成质量。',
              arguments: [{ text: '本地测试论据', sourceIds: ids }],
              conditions: [],
              risks: [],
              sourceIds: ids,
              confidence: 0.5,
            },
          ],
        },
      ],
    }
    return json(200, { choices: [{ message: { content: JSON.stringify(analysis) } }] })
  }
  return json(404, {})
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
process.env.MOCK_MODE = 'false'
process.env.ZHIHU_API_BASE = `http://127.0.0.1:${server.address().port}`
process.env.ZHIHU_ACCESS_SECRET = 'fixture-only-not-a-real-credential'
process.env.ZHIHU_REQUEST_DELAY_MS = '25'
const { analyzeRoundtableDeep } = await import('../dist/services/analysisService.js')
const delayMs = 25
const q = (n) => `https://www.zhihu.com/question/${n}`
const search = (question, id, extra = {}) => ({
  Title: '本地测试来源',
  Url: `${q(question)}/answer/${id}`,
  ContentID: String(id),
  ContentType: 'Answer',
  ContentText: '仅用于测试的来源摘要。',
  CommentCount: 5,
  ...extra,
})
const answer = (question, id, extra = {}) => ({
  Url: `${q(question)}/answer/${id}`,
  ContentToken: String(id),
  ContentType: 'Answer',
  Summary: '本地分页回答摘要。',
  ...extra,
})
const pageCalls = () => calls.filter((call) => call.path.endsWith('/question_answers'))
function reset(searchItems, page) {
  fixture = { search: searchItems, page }
  calls.length = 0
}
async function run(budget) {
  const progress = []
  const result = await analyzeRoundtableDeep({ query: '测试议题', retrievalBudget: budget }, (p) =>
    progress.push(p),
  )
  assert.equal(fixture.aiRequests, 1)
  assert.equal(result.mode, 'live') // live here means service branch, not real external API data.
  assert.equal(result.retrieval.collectedSources, result.sources.length)
  assert.ok(progress.every((p) => p.collectedSources <= budget))
  return { result, progress }
}
after(async () => {
  server.closeAllConnections()
  await new Promise((resolve) => server.close(resolve))
})

test(
  'rotates questions fairly and passes each question NextOffset without deriving it from page size',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001), search(200, 2001)], (url, offset, limit) => {
      assert.ok(limit <= 50)
      const question = url === q(100) ? 100 : 200
      return {
        items: [answer(question, question * 10 + (offset === 0 ? 2 : 3))],
        paging: { IsEnd: offset !== 0, NextOffset: question === 100 ? 73 : 99 },
      }
    })
    const { result } = await run(6)
    assert.deepEqual(
      pageCalls().map((c) => [c.params.QuestionUrl, Number(c.params.Offset)]),
      [
        [q(100), 0],
        [q(200), 0],
        [q(100), 73],
        [q(200), 99],
      ],
    )
    assert.equal(result.sources.length, 6)
    assert.deepEqual(fixture.searchParams, { Query: '测试议题', Count: '6' })
  },
)

test(
  'HTTP 429 on the first question stops every remaining question and retains search sources for AI',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001), search(200, 2001)], () => ({
      status: 429,
      body: { Message: 'rate limited fixture' },
    }))
    const { result, progress } = await run(10)
    assert.equal(pageCalls().length, 1)
    assert.equal(pageCalls()[0].params.QuestionUrl, q(100))
    assert.equal(result.sources.length, 2)
    assert.ok(result.warnings.some((w) => w.includes('停止所有问题')))
    assert.ok(fixture.prompt.includes(q(100)) && fixture.prompt.includes(q(200)))
    assert.equal(progress.at(-1).stage, 'analyzing')
  },
)

test(
  'HTTP 429 after a successful page preserves new answers and stops both rotation and future rounds',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001), search(200, 2001), search(300, 3001)], (url) =>
      url === q(100)
        ? { items: [answer(100, 1002)], paging: { IsEnd: false, NextOffset: 73 } }
        : { status: 429, body: {} },
    )
    const { result } = await run(10)
    assert.deepEqual(
      pageCalls().map((c) => c.params.QuestionUrl),
      [q(100), q(200)],
    )
    assert.equal(result.sources.length, 4)
    assert.ok(result.sources.some((source) => source.url.endsWith('/1002')))
  },
)

test(
  'failed expansion attempts and the first expansion after search obey the request interval',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001), search(200, 2001), search(300, 3001)], (url) =>
      url === q(100)
        ? { status: 503, body: {} }
        : {
            items: [answer(url === q(200) ? 200 : 300, url === q(200) ? 2002 : 3002)],
            paging: { IsEnd: true },
          },
    )
    const { result } = await run(10)
    const contentCalls = calls.filter((c) => !c.path.includes('chat/completions'))
    assert.equal(pageCalls().length, 3)
    for (let i = 1; i < contentCalls.length; i++)
      assert.ok(
        contentCalls[i].started - contentCalls[i - 1].finished >= delayMs - 3,
        'each attempt must wait even after HTTP 503',
      )
    assert.equal(result.sources.length, 5)
    assert.ok(result.warnings.some((w) => w.includes('暂时不可用')))
  },
)

test(
  'repeated sources are deduplicated and interaction warning counts final unique selected sources',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001, { CommentCount: 0 })], () => ({
      items: [answer(100, 1002), answer(100, 1002), answer(100, 1003), answer(100, 1004)],
      paging: { IsEnd: true },
    }))
    const { result } = await run(3)
    assert.equal(result.sources.length, 3)
    assert.equal(new Set(result.sources.map((source) => source.url)).size, 3)
    assert.equal(result.sources[0].commentCount, 0)
    assert.equal(
      result.warnings.find((w) => w.includes('数据均未提供')),
      '2 条最终来源的评论、赞同和收藏数据均未提供，已按互动信息未知的补充来源处理。',
    )
    assert.ok(result.warnings.some((w) => w.includes('已合并 1 条重复来源')))
  },
)

test(
  'missing interaction warning includes search articles rather than blaming the answer endpoint',
  { timeout: 5000 },
  async () => {
    reset(
      [
        search(100, 1, {
          Url: 'https://zhuanlan.zhihu.com/p/1',
          ContentType: 'Article',
          CommentCount: undefined,
        }),
        search(200, 2, {
          Url: 'https://zhuanlan.zhihu.com/p/2',
          ContentType: 'Article',
          CommentCount: undefined,
        }),
      ],
      () => {
        throw new Error('No question expansion expected')
      },
    )
    const { result } = await run(2)
    assert.equal(pageCalls().length, 0)
    assert.ok(
      result.warnings.some((w) => w.startsWith('2 条最终来源') && !w.includes('回答摘要接口')),
    )
  },
)

test(
  'duplicate-only advancing pages stop after two no-growth pages instead of requesting forever',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001)], (_url, offset) => ({
      items: [answer(100, 1001)],
      paging: { IsEnd: false, NextOffset: offset + 10 },
    }))
    const { result } = await run(10)
    assert.equal(pageCalls().length, 2)
    assert.equal(result.sources.length, 1)
    assert.ok(result.warnings.some((w) => w.includes('连续页面')))
  },
)

test(
  'invalid, repeated and backward NextOffset terminate the affected question',
  { timeout: 5000 },
  async () => {
    for (const next of [undefined, 0, -1, 1.5, 'invalid']) {
      reset([search(100, 1001)], () => ({
        items: [answer(100, 1002)],
        paging: { IsEnd: false, NextOffset: next },
      }))
      await run(10)
      assert.equal(pageCalls().length, 1)
    }
    reset([search(100, 1001)], (_url, offset) => ({
      items: [answer(100, offset + 2000)],
      paging: { IsEnd: false, NextOffset: offset === 0 ? 73 : 12 },
    }))
    await run(10)
    assert.deepEqual(
      pageCalls().map((c) => Number(c.params.Offset)),
      [0, 73],
    )
  },
)

test(
  'budget already met avoids extra pages; empty terminal pages preserve existing sources',
  { timeout: 5000 },
  async () => {
    reset([search(100, 1001)], () => {
      throw new Error('Budget met; do not expand')
    })
    await run(1)
    assert.equal(pageCalls().length, 0)
    reset([search(100, 1001)], () => ({ items: [], paging: { IsEnd: true, NextOffset: 73 } }))
    const { result } = await run(10)
    assert.equal(pageCalls().length, 1)
    assert.equal(result.sources.length, 1)
  },
)
