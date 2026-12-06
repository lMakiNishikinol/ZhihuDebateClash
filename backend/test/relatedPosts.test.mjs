import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

// All API interactions terminate at this loopback fixture. No real credentials or API quota.
let fixture = {}
const calls = []
const upstream = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  const kind = url.pathname.endsWith('/question_answers')
    ? 'answers'
    : url.pathname.endsWith('/zhihu_search')
      ? 'search'
      : 'unexpected'
  calls.push({ kind, path: url.pathname, params: Object.fromEntries(url.searchParams) })
  const response = fixture[kind] ?? { status: 500, body: {} }
  res.writeHead(response.status ?? 200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(response.body ?? { Code: 0, Data: { Items: response.items ?? [] } }))
})
await new Promise((resolve) => upstream.listen(0, '127.0.0.1', resolve))
process.env.MOCK_MODE = 'false'
process.env.ZHIHU_API_BASE = `http://127.0.0.1:${upstream.address().port}`
process.env.ZHIHU_ACCESS_SECRET = 'fixture-only-not-a-real-credential'
process.env.ZHIHU_REQUEST_DELAY_MS = '0'
const { app } = await import('../dist/app.js')
const { env } = await import('../dist/config/env.js')
const server = app.listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
const base = `http://127.0.0.1:${server.address().port}/api/topics/related-posts`
const source = (id, title, extra = {}) => ({
  Title: title,
  ContentType: 'Answer',
  Url: `https://www.zhihu.com/question/10/answer/${id}`,
  ...extra,
})
const reset = (data = {}) => {
  fixture = data
  calls.length = 0
  env.MOCK_MODE = false
}
async function get(query, limit) {
  const params = new URLSearchParams()
  if (query !== undefined) params.set('query', query)
  if (limit !== undefined) params.set('limit', String(limit))
  const response = await fetch(base + '?' + params)
  return { status: response.status, body: await response.json() }
}
after(async () => {
  for (const instance of [server, upstream]) {
    instance.closeAllConnections()
    await new Promise((resolve) => instance.close(resolve))
  }
})

test('registered route returns live related posts ranked by keyword match then real likes, capped at three', async () => {
  reset({
    search: {
      items: [
        source(1, 'AI 就业', { VoteUpCount: 1 }),
        source(2, 'AI 就业', { VoteUpCount: 100 }),
        source(3, 'AI 新闻', { ContentText: '就业数据', VoteUpCount: 2 }),
        source(4, '就业趋势', { VoteUpCount: 99999 }),
        source(5, '体育赛事'),
      ],
    },
  })
  const { status, body } = await get(' AI 就业 ')
  assert.equal(status, 200)
  assert.equal(body.mode, 'live')
  assert.equal(body.query, 'AI 就业')
  assert.equal(body.items.length, 3)
  assert.deepEqual(
    body.items.map((item) => item.id),
    ['zhihu-answer-2', 'zhihu-answer-1', 'zhihu-answer-3'],
  )
  assert.ok(
    body.items.every(
      (item) => item.type === 'answer' && item.title && item.url && !/支持|反驳/.test(item.reason),
    ),
  )
  assert.ok(Number.isFinite(Date.parse(body.generatedAt)))
  assert.deepEqual(calls, [
    {
      kind: 'search',
      path: '/api/v1/content/zhihu_search',
      params: { Query: 'AI 就业', Count: '10' },
    },
  ])
  const smaller = await get('AI 就业', 1)
  assert.equal(smaller.body.items.length, 1)
})

test('type mapping, canonical URL deduplication and stable large numeric IDs', async () => {
  reset({
    search: {
      items: [
        source('2097382150509282751', '人工智能', {
          Url: 'https://zhihu.com/question/10/answer/2097382150509282751?tracking=a#x',
          VoteUpCount: 1,
        }),
        source('2097382150509282751', '人工智能', { VoteUpCount: 10 }),
        source(2, '人工智能问题', {
          ContentType: 'Question',
          Url: 'https://www.zhihu.com/question/20?x=1',
        }),
        source(3, '人工智能文章', {
          ContentType: 'Article',
          Url: 'https://zhuanlan.zhihu.com/p/30',
        }),
      ],
    },
  })
  const first = await get('人工智能')
  const second = await get('人工智能')
  assert.equal(first.body.items.length, 3)
  assert.deepEqual(first.body.items, second.body.items)
  assert.equal(new Set(first.body.items.map((item) => item.url)).size, 3)
  assert.ok(
    first.body.items.some(
      (item) =>
        item.id === 'zhihu-answer-2097382150509282751' &&
        item.voteUpCount === 10 &&
        !item.url.includes('?'),
    ),
  )
  assert.deepEqual(
    new Set(first.body.items.map((item) => item.type)),
    new Set(['question', 'answer', 'article']),
  )
})

test('question link calls questionAnswers first, enriches with actual search titles, and only returns that question answers', async () => {
  reset({
    answers: {
      items: [
        {
          Url: 'https://www.zhihu.com/question/88/answer/8801',
          Summary: '实际回答原文摘要',
          VoteUpCount: 9,
        },
        {
          Url: 'https://www.zhihu.com/question/88/answer/8802',
          Summary: '另一条摘要',
          VoteUpCount: 20,
        },
        { Url: 'https://www.zhihu.com/question/99/answer/9901', Summary: '不属于该问题' },
      ],
    },
    search: {
      items: [
        {
          Title: '真实问题标题',
          Url: 'https://www.zhihu.com/question/88',
          ContentType: 'Question',
          AuthorName: '问题作者',
        },
        { Url: 'https://www.zhihu.com/question/88/answer/8801', AuthorName: '回答作者' },
      ],
    },
  })
  const { status, body } = await get('请看看 (https://www.zhihu.com/question/88?utm_source=x)。')
  assert.equal(status, 200)
  assert.deepEqual(
    calls.map((call) => call.kind),
    ['answers', 'search'],
  )
  assert.deepEqual(calls[0].params, {
    QuestionUrl: 'https://www.zhihu.com/question/88',
    Offset: '0',
    Limit: '10',
  })
  assert.deepEqual(calls[1].params, { Query: 'https://www.zhihu.com/question/88', Count: '10' })
  assert.deepEqual(
    body.items.map((item) => item.id),
    ['zhihu-answer-8802', 'zhihu-answer-8801'],
  )
  assert.equal(body.items[0].title, '真实问题标题')
  assert.equal(body.items[0].excerpt, '另一条摘要')
  assert.ok(!('author' in body.items[0]))
  assert.equal(body.items[1].author, '回答作者')
  assert.ok(body.items.every((item) => item.reason === '来自指定知乎问题下的回答'))
})

test('external, spoofed and credential-bearing URLs never trigger questionAnswers or arbitrary URL fetches', async () => {
  for (const query of [
    'https://evil.test/question/88',
    'https://www.zhihu.com.evil.test/question/88',
    'https://www.zhihu.com@evil.test/question/88',
    'https://evil.test/?next=https://www.zhihu.com/question/88',
    'https://www.zhihu.com:444/question/88',
  ]) {
    reset({ search: { items: [] } })
    const { status, body } = await get(query)
    assert.equal(status, 200)
    assert.deepEqual(body.items, [])
    assert.equal(calls.length, 1)
    assert.equal(calls[0].kind, 'search')
  }
})

test('no results, unrelated results and empty question answers all return HTTP 200 and items []', async () => {
  for (const items of [[], [source(1, '体育比赛', { ContentText: '足球赛程' })]]) {
    reset({ search: { items } })
    const { status, body } = await get('人工智能')
    assert.equal(status, 200)
    assert.equal(body.mode, 'live')
    assert.deepEqual(body.items, [])
  }
  reset({ answers: { items: [] } })
  const direct = await get('https://www.zhihu.com/question/88')
  assert.equal(direct.status, 200)
  assert.deepEqual(direct.body.items, [])
  assert.deepEqual(
    calls.map((call) => call.kind),
    ['answers'],
  )
})

test('invalid query and limit use the existing AppError response and never reach upstream', async () => {
  reset()
  for (const query of [undefined, '', '   ', 'x'.repeat(301)]) {
    const result = await get(query)
    assert.equal(result.status, 400)
    assert.equal(result.body.error.code, 'INVALID_REQUEST')
  }
  for (const limit of ['', 0, -1, 4, 1.5, 'NaN', 'Infinity', 'abc', '2.0']) {
    const result = await get('AI', limit)
    assert.equal(result.status, 400)
    assert.equal(result.body.error.code, 'INVALID_REQUEST')
  }
  for (const suffix of ['?query=AI&query=就业', '?query=AI&limit=1&limit=2']) {
    const response = await fetch(base + suffix)
    assert.equal(response.status, 400)
  }
  assert.equal(calls.length, 0)
})

test('mock mode has deterministic dedicated results and a documented empty case, without upstream requests', async () => {
  reset()
  env.MOCK_MODE = true
  const first = await get('人工智能')
  const second = await get('人工智能')
  const empty = await get('mock:no-results')
  assert.equal(first.status, 200)
  assert.equal(first.body.mode, 'mock')
  assert.equal(first.body.items.length, 3)
  assert.deepEqual(first.body.items, second.body.items)
  assert.ok(
    first.body.items.every(
      (item) =>
        item.id.startsWith('mock-') &&
        item.title.startsWith('[Mock]') &&
        new URL(item.url).hostname === 'example.invalid',
    ),
  )
  assert.equal(empty.status, 200)
  assert.equal(empty.body.mode, 'mock')
  assert.deepEqual(empty.body.items, [])
  assert.equal((await get('人工智能', 2)).body.items.length, 2)
  assert.equal(calls.length, 0)
  env.MOCK_MODE = false
})

test('HTTP 429, 401 and 500 preserve existing upstream error handling without fabricated fallback', async () => {
  for (const [upstreamStatus, responseStatus, code] of [
    [429, 429, 'ZHIHU_RATE_LIMITED'],
    [401, 401, 'ZHIHU_AUTH_FAILED'],
    [500, 502, 'ZHIHU_UPSTREAM_ERROR'],
  ]) {
    reset({ search: { status: upstreamStatus, body: {} } })
    const result = await get('人工智能')
    assert.equal(result.status, responseStatus)
    assert.equal(result.body.error.code, code)
    assert.ok(!('mode' in result.body))
    assert.equal(calls.length, 1)
    reset({ answers: { status: upstreamStatus, body: {} } })
    const direct = await get('https://www.zhihu.com/question/88')
    assert.equal(direct.status, responseStatus)
    assert.equal(direct.body.error.code, code)
    assert.equal(calls.length, 1)
  }
})

test('missing Access Secret fails live mode without any upstream call', async () => {
  reset()
  const saved = env.ZHIHU_ACCESS_SECRET
  env.ZHIHU_ACCESS_SECRET = undefined
  try {
    const result = await get('人工智能')
    assert.equal(result.status, 503)
    assert.equal(result.body.error.code, 'ZHIHU_NOT_CONFIGURED')
    assert.equal(calls.length, 0)
  } finally {
    env.ZHIHU_ACCESS_SECRET = saved
  }
})

test('source metadata is not invented, zero likes survive, bad URLs/titles are excluded, and markup is cleaned', async () => {
  reset({
    search: {
      items: [
        source(1, '<b>AI</b>', { VoteUpCount: 0, EditTime: 1790000000 }),
        source(2, 'AI', { Url: undefined }),
        source(3, '  ', { VoteUpCount: 999 }),
        source(4, 'AI', { Url: 'https://www.zhihu.com/' }),
        source(5, 'AI', { Url: 'https://evil.test/p/5' }),
        source(6, 'AI', { ContentType: 'Video' }),
        source(7, 'AI', {
          ContentText: '<script>hidden</script><p>实际&nbsp;摘要 &amp; 内容</p>',
          AuthorName: '真实作者',
          VoteUpCount: -1,
        }),
      ],
    },
  })
  const { body } = await get('AI')
  assert.equal(body.items.length, 2)
  const zero = body.items.find((item) => item.id === 'zhihu-answer-1')
  assert.equal(zero.voteUpCount, 0)
  for (const key of ['author', 'publishedAt', 'excerpt']) assert.ok(!(key in zero))
  const other = body.items.find((item) => item.id === 'zhihu-answer-7')
  assert.equal(other.excerpt, '实际 摘要 & 内容')
  assert.equal(other.author, '真实作者')
  assert.ok(!('voteUpCount' in other))
  assert.ok(body.items.every((item) => !item.url.includes('evil.test')))
})

test('question answers with no observed title remain empty instead of getting synthetic headings', async () => {
  reset({
    answers: {
      items: [{ Url: 'https://www.zhihu.com/question/88/answer/8801', Summary: '实际摘要' }],
    },
    search: { items: [] },
  })
  const result = await get('https://www.zhihu.com/question/88')
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.items, [])
  assert.equal(calls.length, 2)
})

test('metadata lookup failure after answer discovery is an error, not a fake fallback', async () => {
  reset({
    answers: {
      items: [{ Url: 'https://www.zhihu.com/question/88/answer/8801', Summary: '实际摘要' }],
    },
    search: { status: 429, body: {} },
  })
  const result = await get('https://www.zhihu.com/question/88')
  assert.equal(result.status, 429)
  assert.equal(result.body.error.code, 'ZHIHU_RATE_LIMITED')
  assert.ok(!('items' in result.body))
  assert.equal(calls.length, 2)
})

test('malformed Items payload returns a safe upstream error', async () => {
  reset({ search: { body: { Code: 0, Data: { Items: 'not-an-array' } } } })
  const result = await get('AI')
  assert.equal(result.status, 502)
  assert.equal(result.body.error.code, 'ZHIHU_UPSTREAM_ERROR')
})

test('Chinese keyword matches exclude function-word-only hits and English substrings do not count as AI', async () => {
  reset({
    search: {
      items: [
        source(1, '大学毕业考研与工作选择', { VoteUpCount: 1 }),
        source(2, '比赛后新闻', { VoteUpCount: 99999 }),
      ],
    },
  })
  const chinese = await get('大学毕业后考研还是工作')
  assert.deepEqual(
    chinese.body.items.map((item) => item.id),
    ['zhihu-answer-1'],
  )
  reset({
    search: {
      items: [source(3, 'AI industry'), source(4, 'rain and trains', { VoteUpCount: 99999 })],
    },
  })
  const english = await get('AI')
  assert.deepEqual(
    english.body.items.map((item) => item.id),
    ['zhihu-answer-3'],
  )
})
