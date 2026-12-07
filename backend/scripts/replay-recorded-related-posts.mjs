import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
const root = fileURLToPath(new URL('../../', import.meta.url))
export async function replayRecorded() {
  const data = JSON.parse(await readFile(path.join(root, 'backend/test/fixtures/related-posts-v2-recorded-live-regressions.json'), 'utf8'))
  let active
  const calls = []
  const server = createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1')
    calls.push({ method: req.method, path: u.pathname, query: u.searchParams.get('Query'), count: u.searchParams.get('Count') })
    res.setHeader('Content-Type', 'application/json')
    if (req.method !== 'GET' || u.pathname !== '/api/v1/content/zhihu_search' || u.searchParams.get('Count') !== '10' || u.searchParams.get('Query') !== active.query) {
      res.statusCode = 500; res.end(JSON.stringify({ Code: 1 })); return
    }
    res.end(JSON.stringify({ Code: 0, Data: { Items: active.items.slice(0, 10) } }))
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  process.env.DOTENV_CONFIG_PATH = path.join(root, 'backend/test/fixtures/NO_ENV_FILE')
  process.env.DOTENV_CONFIG_QUIET = 'true'
  process.env.MOCK_MODE = 'false'
  process.env.ZHIHU_API_BASE = `http://127.0.0.1:${server.address().port}`
  process.env.ZHIHU_ACCESS_SECRET = 'synthetic-fixture-only-not-a-credential'
  process.env.NO_PROXY = '127.0.0.1,localhost'
  try {
    const { env } = await import('../dist/config/env.js')
    env.ZHIHU_API_BASE = process.env.ZHIHU_API_BASE; env.ZHIHU_ACCESS_SECRET = process.env.ZHIHU_ACCESS_SECRET; env.MOCK_MODE = false
    const before = await import(`../test/support/service-v2-frozen.mjs?run=${server.address().port}`)
    const after = await import(`../dist/services/relatedPostsService.js?recorded=${server.address().port}`)
    const cases = []
    for (const c of data.cases) {
      active = c
      const old = await before.getRelatedPosts(c.query, 3)
      const current = await after.getRelatedPosts(c.query, 3)
      assert.deepEqual(old.items.map(i => i.id), c.observedV2Ids, 'Frozen V2 must reproduce the original live ranking')
      const strip = result => result.items.map(({ id, title, type, url, voteUpCount, reason }) => ({ id, title, type, url, voteUpCount, reason }))
      cases.push({ query: c.query, provenance: c.provenance, before: strip(old), after: strip(current), afterIds: current.items.map(i => i.id) })
    }
    assert.equal(calls.length, data.cases.length * 2)
    return { scope: 'Local HTTP replay of ALREADY SEEN recorded candidate windows; no new live verification', baselineCode: '8097955', currentRevision: 'V2.1', cases, calls, realZhihuRequests: 0, originalPagesOpened: 0, realAiRequests: 0 }
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)) }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const report = await replayRecorded()
  const dir = path.join(root, 'docs/acceptance/issue4-related-posts-live/v2-live')
  await mkdir(dir, { recursive: true })
  await writeFile(path.join(dir, 'followup-replay.json'), JSON.stringify(report, null, 2) + '\n')
  console.log(JSON.stringify(report.cases.map(c => ({ query: c.query, before: c.before.map(i => i.title), after: c.after.map(i => i.title) })), null, 2))
}
