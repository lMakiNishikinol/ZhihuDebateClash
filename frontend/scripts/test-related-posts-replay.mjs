/* global document, innerWidth */
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
import { chromium } from 'playwright'

// OFFLINE regression only. Never loads .env or connects to a Zhihu/AI provider.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const saved = JSON.parse(
  await readFile(
    path.join(root, '../docs/acceptance/issue4-related-posts-live/evidence.json'),
    'utf8',
  ),
).related.body
const output = path.join(root, 'artifacts/related-posts-replay')
await mkdir(output, { recursive: true })
let analysisState = 'running'
const counts = { related: 0, fixtureAnalysis: 0 }
const fixture = createServer((request, response) => {
  const url = new URL(request.url, 'http://127.0.0.1')
  response.setHeader('Content-Type', 'application/json')
  if (url.pathname === '/api/topics/related-posts') {
    counts.related++
    response.end(JSON.stringify(saved))
  } else if (request.method === 'POST' && url.pathname === '/api/roundtables/analyze/jobs') {
    counts.fixtureAnalysis++
    response.statusCode = 202
    response.end(
      JSON.stringify({
        jobId: 'job_offline_replay',
        status: 'queued',
        query: saved.query,
        retrievalBudget: 30,
        progress: { stage: 'queued', collectedSources: 0, targetSources: 30 },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    )
  } else if (url.pathname === '/api/roundtables/analyze/jobs/job_offline_replay') {
    response.end(
      JSON.stringify({
        jobId: 'job_offline_replay',
        status: analysisState,
        query: saved.query,
        retrievalBudget: 30,
        progress: { stage: 'analyzing', collectedSources: 30, targetSources: 30 },
        ...(analysisState === 'failed'
          ? { error: { code: 'AI_OUTPUT_INVALID', message: 'Offline fixture: analysis failed' } }
          : {}),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }),
    )
  } else {
    response.statusCode = 404
    response.end(JSON.stringify({ error: { code: 'OFFLINE_FIXTURE_ONLY' } }))
  }
})
await new Promise((resolve) => fixture.listen(0, '127.0.0.1', resolve))
const backend = `http://127.0.0.1:${fixture.address().port}`
let server, browser
const report = {
  testMode: 'offline historical response replay; NOT a new Live API verification',
  passed: [],
  pageErrors: [],
}
try {
  server = await preview({
    root,
    preview: {
      host: '127.0.0.1',
      port: 5187,
      strictPort: true,
      proxy: { '/api': { target: backend, changeOrigin: true } },
    },
  })
  browser = await chromium.launch({ channel: 'chrome' })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', () => report.pageErrors.push('Uncaught page error'))
  const safeOrigins = new Set(['http://127.0.0.1:5187', backend])
  page.on('request', (request) =>
    assert.ok(
      safeOrigins.has(new URL(request.url()).origin),
      'Regression must not contact any external provider',
    ),
  )
  await page.goto('http://127.0.0.1:5187/topic/' + encodeURIComponent(saved.query))
  const region = page.getByRole('region', { name: '相关帖子' })
  await region.getByText('实时检索', { exact: true }).waitFor()
  assert.equal(await page.getByRole('group', { name: '全局观点罗盘' }).count(), 0)
  const expected = saved.items.map((item) => ({ title: item.title, url: item.url }))
  const readLinks = () =>
    region
      .getByRole('link')
      .evaluateAll((links) =>
        links.map((a) => ({ title: a.querySelector('b').textContent, url: a.href })),
      )
  assert.deepEqual(await readLinks(), expected)
  await page.screenshot({ path: path.join(output, 'loading-desktop.png'), fullPage: true })
  report.passed.push('AI loading: three recorded titles/types/links shown independently')
  analysisState = 'failed'
  await page.getByText('分析失败', { exact: true }).waitFor()
  assert.deepEqual(await readLinks(), expected)
  assert.equal(await page.getByRole('region', { name: '相关帖子' }).count(), 1)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: path.join(output, 'error-desktop.png'), fullPage: true })
  report.passed.push('AI failure: same three cards stay visible, one region, no desktop overflow')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: '相关帖子', exact: true }).click()
  await region.waitFor({ state: 'visible' })
  assert.deepEqual(await readLinks(), expected)
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
  await page.screenshot({ path: path.join(output, 'error-mobile.png'), fullPage: true })
  await page.keyboard.press('Escape')
  await region.waitFor({ state: 'detached' })
  await page.getByRole('button', { name: '相关帖子', exact: true }).click()
  await region.waitFor({ state: 'visible' })
  assert.deepEqual(counts, { related: 1, fixtureAnalysis: 1 })
  assert.deepEqual(report.pageErrors, [])
  report.passed.push('390px drawer, Escape/reopen: one local GET, zero real Zhihu/AI calls')
  report.counts = counts
  console.log('PASS offline response replay: loading/error, desktop/mobile, one related GET')
} finally {
  await writeFile(path.join(output, 'report.json'), JSON.stringify(report, null, 2))
  await browser?.close()
  await new Promise((resolve) => (server ? server.httpServer.close(resolve) : resolve()))
  await new Promise((resolve) => fixture.close(resolve))
}
