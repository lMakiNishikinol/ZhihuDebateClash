/* eslint-disable no-undef */
/**
 * 降级与可读性审计：
 * 1) prefers-reduced-motion: reduce 下，常驻动画是否真的停了；
 * 2) 关键文字/背景 token 的 WCAG 对比度。
 *
 * 用法：node scripts/audit-a11y.mjs（需先 npm run dev，默认 5199，BASE 可改）
 */
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://127.0.0.1:5199'
const topic = '年轻人第一份工作应该选稳定的还是有机会的'

/* ── 1. 减少动态 ───────────────────────────────────── */
const browser = await chromium.launch({ channel: 'chrome' })
const reduced = await browser.newContext({
  reducedMotion: 'reduce',
  viewport: { width: 1440, height: 900 },
})
const page = await reduced.newPage()

const ANIMATED = {
  大厅: [
    ['尘点', '[class*="dust"]'],
    ['红毯扫光', '[class*="carpet"]::after'],
    ['开场浮起', '[class*="intro"] > *'],
    ['空桌呼吸', '[class*="rows"] > li:first-child [class*="tableTop"]'],
    ['探索箭头', '[class*="scrollHint"] span'],
  ],
  房间: [
    ['浮尘', '[class*="dust"]'],
    ['座位进场', 'ul[data-count]'],
  ],
}

const rows = []
for (const [route, entries] of [
  ['/', ANIMATED.大厅],
  [`/topic/${topic}`, ANIMATED.房间],
]) {
  await page.goto(base + encodeURI(route), { waitUntil: 'networkidle' })
  await page.waitForTimeout(2400)
  for (const [label, selector] of entries) {
    const [target, pseudo] = selector.split('::')
    const el = page.locator(target).first()
    if (!(await el.count())) {
      rows.push(`${label}: 选择器未命中 ${selector}`)
      continue
    }
    const info = await el.evaluate((node, p) => {
      const cs = getComputedStyle(node, p ? `::${p}` : undefined)
      return { name: cs.animationName, duration: cs.animationDuration }
    }, pseudo)
    const stopped = info.name === 'none' || parseFloat(info.duration) === 0
    rows.push(
      `${stopped ? 'ok  ' : 'FAIL'} 减少动态 · ${label} animation=${info.name}/${info.duration}`,
    )
  }
}

/* ── 2. 对比度 ─────────────────────────────────────── */
const css = readFileSync(new URL('../src/styles/globals.css', import.meta.url), 'utf8')
const token = (name) => {
  const match = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`))
  return match?.[1] ?? null
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const luminance = (hex) => {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (fg, bg) => {
  const [l1, l2] = [luminance(fg), luminance(bg)].sort((a, b) => b - a)
  return (l1 + 0.05) / (l2 + 0.05)
}

const PAIRS = [
  ['大厅正文', 'hall-ink', 'hall-wall-deep'],
  ['大厅次要文字', 'hall-ink-soft', 'hall-wall-deep'],
  ['大厅金色小标', 'hall-gold', 'hall-wall-deep'],
  ['房间正文', 'room-ink', 'room-bg'],
  ['房间次要文字', 'room-ink-soft', 'room-bg'],
  ['房间次要文字（面板上）', 'room-ink-soft', 'room-panel-2'],
  ['房间金色', 'room-gold', 'room-bg'],
  ['房间金色（面板上）', 'room-gold', 'room-panel-2'],
  ['依据·有', 'evidence-strong', 'room-bg'],
  ['依据·弱', 'evidence-weak', 'room-bg'],
  ['依据·缺', 'evidence-missing', 'room-bg'],
]

const contrast = []
for (const [label, fgName, bgName] of PAIRS) {
  const fg = token(fgName)
  const bg = token(bgName)
  if (!fg || !bg) {
    contrast.push(`${label}: token 缺失（${fgName}/${bgName}）`)
    continue
  }
  const r = ratio(fg, bg)
  contrast.push(
    `${r >= 4.5 ? 'ok  ' : r >= 3 ? 'warn' : 'FAIL'} ${label} ${r.toFixed(2)}:1（${fg} on ${bg}）`,
  )
}

console.log(rows.join('\n'))
console.log('\n' + contrast.join('\n'))
const failed = [...rows, ...contrast].some((line) => line.startsWith('FAIL'))
console.log('\n' + (failed ? 'FAIL' : 'PASS'))
await browser.close()
process.exit(failed ? 1 : 0)
