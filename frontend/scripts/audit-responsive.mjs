/**
 * 响应式审查：同一组路由在手机 / 横屏 / 平板 / 笔记本 / 宽屏下逐一截图并断言。
 *
 * `verify:page` 只跑 1440×900；改版时真正出问题的是窄屏和矮屏，
 * 所以这里补一条按断点取证的流程。判据：
 * - FAIL：横向溢出、h1 缺失、圆桌座位被舞台裁掉、未捕获异常、非 /api 控制台错误。
 * - WARN：触控目标小于 40px、圆桌气泡字号小于 12px、/api 请求失败（后端没起）。
 *
 * 起前端的方式与 `verify-page.mjs` 一致，环境变量也沿用：
 * `VERIFY_BASE_URL` 复用已跑的服务，`AUDIT_PORT` 自起服务的端口（默认 5184）。
 * 圆桌要先等分析任务出结果，所以房间路由单独给了更长的 settle 时间。
 */
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PORT = process.env.AUDIT_PORT || '5184'
const BASE_URL = process.env.VERIFY_BASE_URL || `http://127.0.0.1:${PORT}`
const STAMP = new Date().toISOString().replace(/[:.]/g, '-')
const API_REQUEST = /\/api(\/|$)/

const DEMO_QUESTION = '年轻人第一份工作应该选稳定的还是有机会的'
const TOPIC = `/topic/${encodeURIComponent(DEMO_QUESTION)}`

/** 断点取自真实设备：320 是最窄的手机，667×375 是横屏矮屏。 */
const PRESETS = [
  { name: 'phone-320', width: 320, height: 720, touch: true },
  { name: 'phone-390', width: 390, height: 844, touch: true },
  { name: 'landscape-667', width: 667, height: 375, touch: true, short: true },
  { name: 'tablet-820', width: 820, height: 1180, touch: true },
  { name: 'laptop-1280', width: 1280, height: 800 },
  { name: 'desktop-1440', width: 1440, height: 900 },
]

const ROUTES = [
  { path: '/', settle: 1600 },
  { path: '/ask', settle: 1200 },
  { path: TOPIC, settle: 7000, room: true },
  { path: `${TOPIC}/v1`, settle: 7000, room: true },
]

const failures = []
const warnings = []

async function waitForServer(url, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      // 还没起来。
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  return false
}

async function startDevServer() {
  if (process.env.VERIFY_BASE_URL) {
    console.log(`复用已运行的服务：${BASE_URL}`)
    return { stop: () => {} }
  }
  const viteBin = path.join(FRONTEND_ROOT, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(process.execPath, [viteBin, '--port', PORT, '--strictPort'], {
    cwd: FRONTEND_ROOT,
    shell: false,
    stdio: 'ignore',
    env: { ...process.env },
  })
  const stop = () => {
    if (child.exitCode !== null) return
    spawn('taskkill', ['/pid', String(child.pid), '/f', '/t'], { stdio: 'ignore' })
  }
  if (!(await waitForServer(BASE_URL, 60000))) {
    stop()
    throw new Error(`vite 没能在 60s 内就绪：${BASE_URL}`)
  }
  return { stop }
}

async function launchBrowser() {
  for (const options of [{}, { channel: 'chrome' }, { channel: 'msedge' }]) {
    try {
      return await chromium.launch(options)
    } catch {
      // 换下一个。
    }
  }
  throw new Error('没有可用浏览器：装 playwright chromium，或本机装 Chrome / Edge。')
}

/** 在页面里量一遍：溢出、被裁的座位、触控目标与字号。 */
function measure() {
  const doc = globalThis.document
  const root = doc.documentElement
  const rectOf = (element) => {
    const rect = element.getBoundingClientRect()
    return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
  }
  const stage = doc.querySelector('section[aria-labelledby="stage-title"]')
  const seats = [...doc.querySelectorAll('button[aria-label^="选择观点"]')].map((button) => ({
    label: button.getAttribute('aria-label') || '',
    li: rectOf(button.closest('li') || button),
    bubble: (() => {
      const bubble = (button.closest('li') || button).querySelector('p')
      if (!bubble) return null
      const style = globalThis.getComputedStyle(bubble)
      return { fontSize: Number.parseFloat(style.fontSize), ...rectOf(bubble) }
    })(),
  }))
  const smallTargets = [...doc.querySelectorAll('main a[href], main button')]
    .filter((element) => {
      const style = globalThis.getComputedStyle(element)
      if (style.display === 'none' || style.visibility === 'hidden') return false
      const rect = element.getBoundingClientRect()
      if (rect.width === 0 || rect.height === 0) return false
      return rect.height < 40 || rect.width < 40
    })
    .map((element) => {
      const rect = element.getBoundingClientRect()
      const name =
        element.getAttribute('aria-label') ||
        (element.textContent || '').trim().slice(0, 18) ||
        element.tagName
      return { name, height: Math.round(rect.height), width: Math.round(rect.width) }
    })
    .slice(0, 8)

  return {
    overflowX: root.scrollWidth - root.clientWidth,
    mainHeight: doc.querySelector('main#main-content')?.getBoundingClientRect().height || 0,
    h1: (doc.querySelector('h1')?.textContent || '').trim(),
    hasStage: Boolean(stage),
    stage: stage ? rectOf(stage) : null,
    seats,
    smallTargets,
  }
}

async function runPreset(browser, preset, route) {
  const context = await browser.newContext({
    viewport: { width: preset.width, height: preset.height },
    isMobile: Boolean(preset.touch),
    hasTouch: Boolean(preset.touch),
    deviceScaleFactor: 1,
  })
  const page = await context.newPage()
  const pageErrors = []
  const consoleErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() !== 'error') return
    const text = message.text()
    if (API_REQUEST.test(text) || API_REQUEST.test(message.location()?.url || '')) return
    consoleErrors.push(text.slice(0, 160))
  })

  const label = `${preset.name} ${route.path}`
  const result = {
    preset: preset.name,
    route: route.path,
    viewport: `${preset.width}x${preset.height}`,
  }

  try {
    await page.goto(`${BASE_URL}${route.path}`, {
      waitUntil: 'domcontentloaded',
      timeout: 30000,
    })
    await page.waitForSelector('main#main-content', { timeout: 30000 })
    await page.waitForTimeout(route.settle)
    const metrics = await page.evaluate(measure)
    result.metrics = metrics

    if (metrics.overflowX > 2) fail(`${label} 横向溢出 ${metrics.overflowX}px`)
    if (!metrics.h1) fail(`${label} 没有 h1`)
    if (metrics.mainHeight <= 0) fail(`${label} 主内容高度为 0`)

    if (route.room) {
      if (!metrics.hasStage) fail(`${label} 没渲染出舞台`)
      if (metrics.seats.length === 0) fail(`${label} 舞台上没有观点座位`)
      const stage = metrics.stage
      if (stage) {
        for (const seat of metrics.seats) {
          const clipped =
            seat.li.bottom > stage.bottom + 2 ||
            seat.li.top < stage.top - 2 ||
            seat.li.left < stage.left - 2 ||
            seat.li.right > stage.right + 2
          if (clipped) {
            fail(
              `${label} 座位「${seat.label.replace('选择观点：', '')}」被舞台裁掉 ` +
                `(seat ${Math.round(seat.li.top)}–${Math.round(seat.li.bottom)} vs stage ${Math.round(stage.top)}–${Math.round(stage.bottom)})`,
            )
          }
          const bubble = seat.bubble
          if (bubble && bubble.fontSize < 12) {
            warn(
              `${label} 座位「${seat.label.replace('选择观点：', '')}」气泡字号 ${bubble.fontSize}px`,
            )
          }
          if (bubble && (bubble.right > stage.right + 2 || bubble.left < stage.left - 2)) {
            fail(`${label} 座位「${seat.label.replace('选择观点：', '')}」气泡超出舞台左右边界`)
          }
        }
      }
    }

    if (preset.touch && metrics.smallTargets.length > 0) {
      for (const target of metrics.smallTargets) {
        warn(`${label} 触控目标偏小：${target.name} ${target.width}×${target.height}`)
      }
    }

    const shotDir = path.join(FRONTEND_ROOT, 'artifacts', 'responsive', STAMP)
    await mkdir(shotDir, { recursive: true })
    const shotPath = path.join(
      shotDir,
      `${preset.name}-${route.path.replace(/\W+/g, '-') || 'root'}.png`,
    )
    await page.screenshot({ path: shotPath, fullPage: true })
    result.screenshot = path.relative(FRONTEND_ROOT, shotPath)
  } catch (error) {
    fail(`${label} 中断：${error.message}`)
  } finally {
    for (const message of pageErrors) fail(`${label} 未捕获异常：${message}`)
    for (const message of consoleErrors) fail(`${label} 控制台错误：${message}`)
    await context.close()
  }

  return result
}

function fail(message) {
  failures.push(message)
}

function warn(message) {
  warnings.push(message)
}

async function main() {
  const started = Date.now()
  const server = await startDevServer()
  const browser = await launchBrowser()
  const results = []

  try {
    for (const preset of PRESETS) {
      for (const route of ROUTES) {
        const result = await runPreset(browser, preset, route)
        results.push(result)
        const seats = result.metrics?.seats?.length ?? 0
        console.log(
          `${preset.name.padEnd(14)} ${route.path === '/' ? '大厅' : route.path === '/ask' ? '提问' : '圆桌'}  座位 ${seats}`,
        )
      }
    }
  } finally {
    await browser.close()
    server.stop()
  }

  const reportDir = path.join(FRONTEND_ROOT, 'artifacts', 'responsive', STAMP)
  await mkdir(reportDir, { recursive: true })
  await writeFile(
    path.join(reportDir, 'report.json'),
    JSON.stringify({ baseUrl: BASE_URL, results, failures, warnings }, null, 2),
  )

  if (warnings.length > 0) {
    console.log('\nWARN')
    for (const message of warnings) console.log(`  - ${message}`)
  }
  console.log(
    `\n耗时 ${((Date.now() - started) / 1000).toFixed(1)}s，产物 ${path.relative(FRONTEND_ROOT, reportDir)}`,
  )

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
