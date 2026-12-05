import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import process from 'node:process'
import { URL } from 'node:url'
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://127.0.0.1:5173'
const errorBase = process.env.ERROR_BASE
const jobsPath = '/api/roundtables/analyze/jobs'
const report = []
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
    JSON.stringify({ base, errorBase, passed: report }, null, 2),
  )
}
