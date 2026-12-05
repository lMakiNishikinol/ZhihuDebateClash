/* eslint-disable no-undef -- 这两处 document/getComputedStyle 在 page.evaluate 里由浏览器提供 */
/**
 * 一次性工具：把 PM 原型里运行时生成的 SVG 与配色原样导出，
 * 作为 React 侧还原的依据（几何、颜色、文字都要能对上）。
 *
 * 用法：node scripts/extract-prototype.mjs <html> <outDir>
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const [, , htmlPath, outDir] = process.argv
await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load', timeout: 60_000 })
await page.waitForTimeout(4000)

const data = await page.evaluate(() => {
  const svgs = Array.from(document.querySelectorAll('svg')).map((el, i) => ({
    index: i,
    width: el.getBoundingClientRect().width,
    height: el.getBoundingClientRect().height,
    outer: el.outerHTML,
  }))

  // 收集实际用到的颜色（含 SVG 属性与计算样式）
  const colors = new Map()
  const bump = (value) => {
    if (!value) return
    const key = String(value).trim()
    if (!key || key === 'none' || key === 'auto') return
    colors.set(key, (colors.get(key) || 0) + 1)
  }
  for (const el of document.querySelectorAll('*')) {
    const cs = getComputedStyle(el)
    for (const prop of ['color', 'backgroundColor', 'borderTopColor', 'fill', 'stroke']) {
      bump(cs[prop])
    }
    for (const attr of ['fill', 'stroke', 'stop-color']) {
      if (el.hasAttribute(attr)) bump(el.getAttribute(attr))
    }
  }

  const palette = Array.from(colors.entries())
    .filter(([c]) => !c.startsWith('rgba(0, 0, 0, 0)'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)

  // 结构快照：每段的主要容器与文字
  const sections = Array.from(document.querySelectorAll('section')).map((s, i) => ({
    index: i,
    text: (s.innerText || '').trim(),
  }))

  return { svgs, palette, sections }
})

await writeFile(path.join(outDir, 'svg-dump.json'), JSON.stringify(data.svgs, null, 2), 'utf8')
await writeFile(path.join(outDir, 'palette.json'), JSON.stringify(data.palette, null, 2), 'utf8')
await writeFile(
  path.join(outDir, 'sections.txt'),
  data.sections.map((s) => `===== ${s.index} =====\n${s.text}`).join('\n\n'),
  'utf8',
)

await browser.close()
console.log(
  'svgs:',
  data.svgs.length,
  'palette:',
  data.palette.length,
  'sections:',
  data.sections.length,
)
