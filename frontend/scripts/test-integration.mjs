/* global document, innerWidth */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { URL } from 'node:url'
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://127.0.0.1:5173'
const errorBase = process.env.ERROR_BASE
const jobsPath = '/api/roundtables/analyze/jobs'
const report = []
const relatedHttp = []
const relatedPageRequests = {}
const browser = await chromium.launch({ channel: 'chrome' })

function passed(label) {
  report.push(label)
  console.log('PASS', label)
}

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  const request = page.request
  const health = await request.get(base + '/api/health')
  assert.equal(health.status(), 200)
  assert.equal((await health.json()).mockMode, true, '验收使用已启动的 Mock 后端')
  assert.equal((await request.get(base + '/api/recommendations/questions?limit=13')).status(), 400)
  assert.equal((await request.post(base + jobsPath, { data: { query: '' } })).status(), 400)
  const missing = await request.get(base + jobsPath + '/not-found')
  assert.equal(missing.status(), 404)
  assert.equal((await missing.json()).error.code, 'ANALYSIS_JOB_NOT_FOUND')
  const anonymous = await request.get(base + '/api/auth/zhihu/me')
  assert.equal(anonymous.status(), 401)
  assert.equal((await anonymous.json()).error.code, 'ZHIHU_NOT_LOGGED_IN')
  passed('真实 HTTP 健康状态、参数校验、任务缺失和匿名 OAuth 状态')

  // Actual PR #8 backend HTTP, never page.route or browser-injected fixtures.
  for (const query of ['人工智能行业的发展趋势', 'mock:no-results']) {
    const response = await request.get(
      base + '/api/topics/related-posts?' + new URLSearchParams({ query, limit: '3' }),
    )
    assert.equal(response.status(), 200)
    const body = await response.json()
    assert.equal(body.mode, 'mock')
    assert.equal(body.query, query)
    assert.equal(body.items.length, query === 'mock:no-results' ? 0 : 3)
    relatedHttp.push({ httpStatus: response.status(), ...body })
  }
  passed('PR #8 Mock 后端实际 HTTP：普通议题 3 条、空场景 0 条')

  let recommendationRequests = 0
  page.on('request', (call) => {
    if (new URL(call.url()).pathname === '/api/recommendations/questions') recommendationRequests++
  })

  await page.goto(base)
  await page.getByText('演示数据', { exact: true }).waitFor()
  const roomEnter = page.getByRole('link', { name: /进入圆桌/ }).first()
  const created = page.waitForResponse(
    (r) => new URL(r.url()).pathname === jobsPath && r.request().method() === 'POST',
  )
  const polled = page.waitForResponse((r) => new URL(r.url()).pathname.startsWith(jobsPath + '/'))
  await roomEnter.click()
  assert.equal((await created).status(), 202)
  assert.equal((await polled).status(), 200)
  await page.getByRole('heading', { name: '本桌观点总览' }).waitFor()
  passed('大厅推荐、建任务、轮询及圆桌渲染')

  const select = page.getByRole('button', { name: '选择观点：先工作' })
  await page.setViewportSize({ width: 390, height: 844 })
  const archive = page.getByRole('complementary', { name: '观点档案' })
  const compass = page.getByRole('complementary', { name: '观点导航' })
  await archive.waitFor({ state: 'hidden' })
  await compass.waitFor({ state: 'hidden' })
  const roomUrl = page.url()
  await select.click()
  await archive.getByRole('heading', { name: '先工作' }).waitFor()
  assert.equal(page.url(), roomUrl)
  assert.equal(await compass.count(), 0)
  await page.keyboard.press('Escape')
  await archive.waitFor({ state: 'hidden' })
  await page.setViewportSize({ width: 1440, height: 900 })
  await compass.waitFor()
  passed('跨断点切换、手机抽屉选席和 Escape 收起')

  await page.getByRole('link', { name: '提问', exact: true }).click()
  const input = page.getByLabel('问题或知乎链接')
  const query = '100%25、字面 %2F 和 A/B，如何选择？'
  const submission = page.waitForRequest(
    (call) => new URL(call.url()).pathname === jobsPath && call.method() === 'POST',
  )
  await input.fill(query)
  await input.press('Enter')
  assert.equal((await submission).postDataJSON().query, query)
  await page.getByRole('heading', { name: query, exact: true }).waitFor()
  await page.getByRole('heading', { name: '本桌观点总览' }).waitFor()
  passed('保留百分号和斜杠，回车提交原问题')

  await page.getByRole('link', { name: '提问', exact: true }).click()
  const nextQuery = '中止等待后继续编辑的问题'
  await input.fill(nextQuery)
  await input.press('Enter')
  await page.getByRole('link', { name: '取消并返回提问' }).click()
  await input.waitFor()
  assert.equal(await input.inputValue(), nextQuery)
  assert.equal(recommendationRequests, 1)
  assert.deepEqual(pageErrors, [])
  passed('取消后可编辑原问题，复用大厅推荐')

  const relatedPage = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  relatedPage.on('pageerror', (error) => pageErrors.push(error.message))
  relatedPage.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname !== '/api/topics/related-posts') return
    const query = url.searchParams.get('query')
    relatedPageRequests[query] = (relatedPageRequests[query] ?? 0) + 1
  })
  const relatedQuery = '人工智能行业的发展趋势'
  const relatedResponse = relatedPage.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/topics/related-posts',
  )
  await relatedPage.goto(base + '/topic/' + encodeURIComponent(relatedQuery))
  assert.equal((await relatedResponse).status(), 200)
  await relatedPage.getByRole('heading', { name: '本桌观点总览' }).waitFor()
  const related = relatedPage.getByRole('region', { name: '相关帖子' })
  await related.getByText('演示数据', { exact: true }).waitFor()
  assert.equal(await related.getByRole('link').count(), 0)
  assert.equal(await related.locator('b').count(), 3)
  assert.equal(await relatedPage.locator('a[href*="example.invalid"]').count(), 0)
  await mkdir('artifacts/integration', { recursive: true })
  await relatedPage.screenshot({
    path: 'artifacts/integration/related-mock-desktop.png',
    fullPage: true,
  })
  await relatedPage.setViewportSize({ width: 390, height: 844 })
  await relatedPage.getByRole('button', { name: '讨论罗盘', exact: true }).click()
  await related.getByText('演示数据', { exact: true }).waitFor()
  assert.equal(await related.getByRole('link').count(), 0)
  assert.ok(await relatedPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await relatedPage.screenshot({
    path: 'artifacts/integration/related-mock-mobile.png',
    fullPage: true,
  })
  await relatedPage.keyboard.press('Escape')
  await relatedPage.getByRole('complementary', { name: '观点导航' }).waitFor({ state: 'hidden' })
  passed('页面展示演示标识、Mock 卡片不可点击、手机抽屉与 Escape 正常')

  await relatedPage.setViewportSize({ width: 1440, height: 900 })
  const emptyResponse = relatedPage.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/topics/related-posts',
  )
  await relatedPage.goto(base + '/topic/' + encodeURIComponent('mock:no-results'))
  assert.equal((await emptyResponse).status(), 200)
  await relatedPage.getByRole('heading', { name: '本桌观点总览' }).waitFor()
  const empty = relatedPage.getByRole('region', { name: '相关帖子' })
  assert.equal(await empty.textContent(), '')
  assert.equal(await relatedPage.getByTestId('room-ornament').count(), 1)
  assert.equal(await empty.getByRole('link').count(), 0)
  await relatedPage.screenshot({
    path: 'artifacts/integration/related-empty-desktop.png',
    fullPage: true,
  })
  assert.deepEqual(pageErrors, [])
  assert.deepEqual(relatedPageRequests, { [relatedQuery]: 1, 'mock:no-results': 1 })
  passed('每个议题页面只发起一次相关帖子 GET，调整视口和抽屉不重复请求')
  passed('空 HTTP 结果保留无字装饰，页面无未捕获异常')
  await relatedPage.close()

  if (errorBase) {
    const unavailable = await browser.newPage()
    await unavailable.goto(errorBase + '/topic/' + encodeURIComponent('验证未配置凭证的错误界面'))
    await unavailable.getByText('后端尚未配置', { exact: true }).waitFor()
    assert.equal(await unavailable.getByRole('button', { name: '重新提交' }).count(), 0)
    await unavailable.getByRole('link', { name: '修改问题' }).click()
    assert.equal(
      await unavailable.getByLabel('问题或知乎链接').inputValue(),
      '验证未配置凭证的错误界面',
    )
    passed('后端未配置知乎凭证时提供可用的编辑入口')
  }
} finally {
  await browser.close()
  await mkdir('artifacts/integration', { recursive: true })
  await writeFile(
    'artifacts/integration/report.json',
    JSON.stringify({ base, errorBase, passed: report, relatedHttp, relatedPageRequests }, null, 2),
  )
}
