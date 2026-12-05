/**
 * 页面启动后的截图与元素检查。
 *
 * 收工前必跑：起 vite → 逐路由全页截图 → 断言关键元素
 * 与运行时错误 → 输出 PASS / FAIL。产物落在 `artifacts/page-checks/<时间戳>/`。
 *
 * 判据分两档：
 * - FAIL：未捕获异常、非 `/api` 资源请求失败、关键元素缺失、主内容文字过少、横向溢出。
 * - WARN：`/api` 请求失败（后端没起不是页面的错）、截图体积疑似空白。
 *
 * 可用环境变量：
 * - `VERIFY_BASE_URL`  复用已在跑的服务器，不再自己起 vite。
 * - `VERIFY_PORT`      自起服务的端口，默认 5183。
 * - `VERIFY_ROUTES`    逗号分隔的路由；不传时跑五条标准路由（大厅 / 提问 / 第 1 层 / 第 2 层 / 404）。
 * - `VERIFY_TIMEOUT_MS` 等待单个路由就绪的上限，默认 30000。
 * - `VERIFY_SETTLE_MS`  页面加载后额外等待的时间，默认 1200；验证分析结果页时可调大。
 *
 * 页面不再有前端离线数据源，后端没起时页面会走错误态；这属于 WARN 而不是 FAIL，
 * 但汇报时必须写明「后端未联调」，不能用这份截图冒充联调结果。
 */
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const PORT = process.env.VERIFY_PORT || '5183'
const BASE_URL = process.env.VERIFY_BASE_URL || `http://127.0.0.1:${PORT}`
/** mock 模式下任意 query 都能出结果，这里用演示议题当默认值 */
const DEMO_QUESTION = '年轻人第一份工作应该选稳定的还是有机会的'
const DEFAULT_ROUTES = [
  '/',
  '/ask',
  `/topic/${encodeURIComponent(DEMO_QUESTION)}`,
  `/topic/${encodeURIComponent(DEMO_QUESTION)}/v1`,
  '/definitely-not-a-route',
]
const ROUTES = (() => {
  const fromEnv = (process.env.VERIFY_ROUTES || '')
    .split(',')
    .map((route) => route.trim())
    .filter(Boolean)
  return fromEnv.length > 0 ? fromEnv : DEFAULT_ROUTES
})()
const ROUTE_TIMEOUT_MS = Number(process.env.VERIFY_TIMEOUT_MS || 30000)
/** 页面加载后额外等待多久再断言/截图，给首屏请求与轮询留时间。 */
const SETTLE_MS = Number(process.env.VERIFY_SETTLE_MS || 1200)

const STAMP = new Date().toISOString().replace(/[:.]/g, '-')

/** 后端没起时这些请求会失败，只记 WARN。 */
const API_REQUEST = /\/api(\/|$)/

/**
 * 选浏览器：优先 Playwright 自带的 chromium，其次本机已装的 Chrome / Edge。
 *
 * 不自带浏览器时 `npx playwright install chromium` 要下 150MB，
 * 演示机不一定有耐心等；本机装了 Chrome 就直接借用。
 */
async function launchBrowser() {
  const candidates = [
    { label: 'playwright-chromium', options: {} },
    { label: 'chrome', options: { channel: 'chrome' } },
    { label: 'msedge', options: { channel: 'msedge' } },
  ]

  for (const candidate of candidates) {
    try {
      const browser = await chromium.launch(candidate.options)
      console.log(`浏览器：${candidate.label}`)
      return browser
    } catch {
      // 换下一个。
    }
  }

  throw new Error(
    '没有可用浏览器。装一个：`npx playwright install chromium`，或本机装 Chrome / Edge。',
  )
}

/** 关键元素：没有这些，页面等于没渲染出来。 */
const REQUIRED_ELEMENTS = [
  { label: '主内容容器', selector: 'main#main-content' },
  { label: '主导航', selector: 'nav[aria-label="主导航"]' },
  { label: '页脚', selector: 'footer' },
]

const failures = []
const warnings = []

function fail(message) {
  failures.push(message)
}

function warn(message) {
  warnings.push(message)
}

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      // 还没起来，继续等。
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  return false
}

/** 起 vite；返回的 cleanup 负责连同子进程树一起收掉。 */
async function startDevServer() {
  if (process.env.VERIFY_BASE_URL) {
    console.log(`复用已运行的服务：${BASE_URL}`)
    return { stop: () => {} }
  }

  // 直接跑 vite 的入口，绕开 npm 与 shell：Node 24 上 `spawn('npm.cmd')` 会 EINVAL，
  // 而 `shell: true` 又有 DEP0190 警告，这样最干净。
  const viteBin = path.join(FRONTEND_ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [viteBin, '--port', PORT, '--strictPort'], {
    cwd: FRONTEND_ROOT,
    shell: false,
    stdio: 'ignore',
    env: { ...process.env },
  })

  const stop = () => {
    if (child.exitCode !== null) return
    // Windows 下 npm 会再开一层 shell，必须整棵树杀掉。
    spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' })
  }

  const ready = await waitForServer(BASE_URL, 60000)
  if (!ready) {
    stop()
    throw new Error(`vite 没能在 60s 内就绪：${BASE_URL}`)
  }
  return { stop }
}

/** 一个路由跑一遍检查，返回这一轮的结构化结果。 */
async function checkRoute(browser, route) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const consoleErrors = []
  const pageErrors = []
  const badResponses = []

  page.on('pageerror', (error) => {
    pageErrors.push(error.message)
  })
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    const location = message.location()?.url || ''
    if (API_REQUEST.test(text) || API_REQUEST.test(location)) {
      warn(`${route} 控制台报 /api 错误（后端可能没起）：${text.slice(0, 120)}`)
      return
    }
    consoleErrors.push(text.slice(0, 200))
  })
  page.on('response', (response) => {
    const status = response.status()
    if (status < 400) return
    const url = response.url()
    if (API_REQUEST.test(url)) return
    badResponses.push(`${status} ${url}`)
  })
  page.on('requestfailed', (request) => {
    const url = request.url()
    if (API_REQUEST.test(url)) return
    badResponses.push(`FAILED ${url}`)
  })

  const url = `${BASE_URL}${route}`
  const result = { route, url, checks: [], screenshot: null }

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: ROUTE_TIMEOUT_MS })
    await page.waitForSelector(REQUIRED_ELEMENTS[0].selector, { timeout: ROUTE_TIMEOUT_MS })
    // 给首屏渲染与数据加载留一点时间，避免截到半成品。
    await page.waitForTimeout(SETTLE_MS)

    for (const element of REQUIRED_ELEMENTS) {
      const count = await page.locator(element.selector).count()
      const ok = count > 0
      result.checks.push({
        name: element.label,
        selector: element.selector,
        ok,
        detail: `${count} 个`,
      })
      if (!ok) fail(`${route} 缺少${element.label}：${element.selector}`)
    }

    const heading = await page
      .locator('h1')
      .first()
      .textContent()
      .catch(() => null)
    const headingText = (heading || '').trim()
    const headingOk = headingText.length > 0
    result.checks.push({
      name: '一级标题',
      selector: 'h1',
      ok: headingOk,
      detail: headingText.slice(0, 40),
    })
    if (!headingOk) fail(`${route} 没有可见的 h1 标题`)

    // 这段在浏览器里跑，`document` 由页面提供，走 globalThis 取可以避开 node 侧的 no-undef。
    const metrics = await page.evaluate(() => {
      const doc = globalThis.document
      const main = doc.querySelector('main#main-content')
      const root = doc.documentElement
      return {
        textLength: (main?.innerText || '').trim().length,
        mainHeight: main ? main.getBoundingClientRect().height : 0,
        overflowX: root.scrollWidth - root.clientWidth,
      }
    })

    const textOk = metrics.textLength >= 20
    result.checks.push({
      name: '主内容文字量',
      selector: 'main#main-content',
      ok: textOk,
      detail: `${metrics.textLength} 字`,
    })
    if (!textOk) fail(`${route} 主内容文字过少（${metrics.textLength} 字），页面可能没渲染出来`)

    const heightOk = metrics.mainHeight > 0
    result.checks.push({
      name: '主内容有高度',
      selector: 'main#main-content',
      ok: heightOk,
      detail: `${Math.round(metrics.mainHeight)}px`,
    })
    if (!heightOk) fail(`${route} 主内容高度为 0`)

    const overflowOk = metrics.overflowX <= 2
    result.checks.push({
      name: '无横向溢出',
      selector: 'documentElement',
      ok: overflowOk,
      detail: `${metrics.overflowX}px`,
    })
    if (!overflowOk) fail(`${route} 页面横向溢出 ${metrics.overflowX}px`)

    const buffer = await page.screenshot({ fullPage: true })
    const shotDir = path.join(FRONTEND_ROOT, 'artifacts', 'page-checks', STAMP)
    await mkdir(shotDir, { recursive: true })
    const shotName = `${route === '/' ? 'root' : route.replace(/\W+/g, '_').replace(/^_|_$/g, '')}.png`
    const shotPath = path.join(shotDir, shotName)
    await writeFile(shotPath, buffer)
    result.screenshot = path.relative(FRONTEND_ROOT, shotPath)
    result.screenshotBytes = buffer.length
    if (buffer.length < 12000) warn(`${route} 截图只有 ${buffer.length} 字节，可能是空白页`)
  } catch (error) {
    fail(`${route} 检查中断：${error.message}`)
  } finally {
    for (const message of pageErrors) fail(`${route} 未捕获异常：${message}`)
    for (const message of consoleErrors) fail(`${route} 控制台错误：${message}`)
    for (const message of badResponses) fail(`${route} 资源请求失败：${message}`)
    await page.close()
  }

  return result
}

async function main() {
  const started = Date.now()
  const server = await startDevServer()
  const browser = await launchBrowser()
  const results = []

  try {
    for (const route of ROUTES) {
      results.push(await checkRoute(browser, route))
    }
  } finally {
    await browser.close()
    server.stop()
  }

  const reportDir = path.join(FRONTEND_ROOT, 'artifacts', 'page-checks', STAMP)
  await mkdir(reportDir, { recursive: true })
  await writeFile(
    path.join(reportDir, 'report.json'),
    JSON.stringify({ baseUrl: BASE_URL, results, failures, warnings }, null, 2),
  )

  console.log('')
  for (const result of results) {
    console.log(`${result.route}`)
    for (const check of result.checks) {
      console.log(`  ${check.ok ? 'ok  ' : 'FAIL'} ${check.name} → ${check.detail}`)
    }
    if (result.screenshot)
      console.log(`  截图 ${result.screenshot}（${result.screenshotBytes} 字节）`)
  }

  if (warnings.length > 0) {
    console.log('\nWARN')
    for (const message of warnings) console.log(`  - ${message}`)
  }

  console.log(`\n耗时 ${((Date.now() - started) / 1000).toFixed(1)}s`)

  if (failures.length > 0) {
    console.log(`\nFAIL（${failures.length} 项）`)
    for (const message of failures) console.log(`  - ${message}`)
    process.exitCode = 1
    return
  }

  console.log('\nPASS')
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
