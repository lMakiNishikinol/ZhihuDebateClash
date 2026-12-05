/* eslint-disable no-undef -- document 由 page.evaluate 在浏览器里提供 */
/**
 * 一次性工具：把「圆桌递进交互原型」的各个状态渲染出来。
 *
 * 原型是滚动 + 点击驱动的单页（大厅 → 圆桌 → 观点 → 单狗对话），
 * 静态读 HTML 看不到任何东西，必须在浏览器里一步步操作再截图。
 *
 * 用法：node scripts/shot-scroll-demo.mjs <index.html 路径> <输出目录>
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const [, , entry, outDir] = process.argv
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.on('pageerror', (error) => errors.push(String(error)))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})

await page.goto(pathToFileURL(entry).href, { waitUntil: 'load', timeout: 60_000 })
await page.waitForTimeout(2500)

const log = []
async function snap(name, note) {
  const file = path.join(outDir, `${name}.png`)
  await page.screenshot({ path: file })
  const info = await page.evaluate(() => ({
    scrollY: window.scrollY,
    scrollHeight: document.documentElement.scrollHeight,
    h1: Array.from(document.querySelectorAll('h1, h2'))
      .map((el) => el.textContent.trim())
      .slice(0, 6),
    buttons: Array.from(document.querySelectorAll('button, [role="button"], a'))
      .map((el) => (el.textContent || '').trim())
      .filter((t) => t && t.length < 24)
      .slice(0, 24),
    bodyClass: document.body.className,
    appClass: document.querySelector('#app')?.className ?? '',
  }))
  log.push({ name, note, ...info })
  console.log(name, '|', note, '| scroll', info.scrollY, '/', info.scrollHeight)
}

await snap('01-lobby', '初始大厅')

// 大厅往下滚：原型是滚动驱动的长廊
for (const [index, y] of [600, 1200, 1800, 2600].entries()) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y)
  await page.waitForTimeout(900)
  await snap(`02-scroll-${index + 1}`, `滚到 ${y}px`)
}

// 点圆桌推近
const tableHit = page
  .locator('button, [role="button"], .table, [class*="table"], [class*="roundtable"]')
  .first()
if ((await tableHit.count()) > 0) {
  await tableHit.click({ force: true }).catch(() => {})
  await page.waitForTimeout(1600)
  await snap('03-room', '点击圆桌后')
}

// 点一只看山选观点
const dog = page
  .locator('[class*="dog"], [class*="kanshan"], [class*="guest"], [class*="seat"]')
  .first()
if ((await dog.count()) > 0) {
  await dog.click({ force: true }).catch(() => {})
  await page.waitForTimeout(1400)
  await snap('04-viewpoint', '点击看山后')
}

// 试着展开子观点 / 询问
for (const [index, text] of ['展开', '询问', '子观点'].entries()) {
  const target = page.getByRole('button', { name: new RegExp(text) }).first()
  if ((await target.count()) === 0) continue
  await target.click({ force: true }).catch(() => {})
  await page.waitForTimeout(1400)
  await snap(`05-${index + 1}-${text}`, `点击「${text}」后`)
}

await writeFile(path.join(outDir, 'states.json'), JSON.stringify({ log, errors }, null, 2), 'utf8')
await browser.close()
console.log('errors:', errors.length ? errors.slice(0, 4) : 'none')
