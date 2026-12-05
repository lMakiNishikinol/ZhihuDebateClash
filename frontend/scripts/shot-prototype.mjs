/* eslint-disable no-undef -- 这两处 document/getComputedStyle 在 page.evaluate 里由浏览器提供 */
/**
 * 一次性工具：把 PM 原型 HTML 渲染出来并截图，供开发还原界面时对照。
 *
 * 用法：node scripts/shot-prototype.mjs <html 路径> <输出目录>
 * 产物：整页截图 + 页面文字 + 可点击元素清单。
 *
 * 注意：原型是打包后的单文件应用，内容由 JS 运行时生成，
 * 因此必须真的在浏览器里跑，不能靠读源码得到版式。
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const [, , htmlPath, outDir] = process.argv
if (!htmlPath || !outDir) {
  console.error('用法：node scripts/shot-prototype.mjs <html> <outDir>')
  process.exit(1)
}

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch())
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })

const errors = []
page.on('pageerror', (error) => errors.push(String(error)))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})

await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load', timeout: 60_000 })
// 等运行时把 SVG/页面渲染出来
await page.waitForTimeout(4000)

const shots = []
async function shoot(name) {
  const file = path.join(outDir, `${name}.png`)
  await page.screenshot({ path: file, fullPage: true })
  shots.push(name)
}

await shoot('00-initial')

// 页面文字
const text = await page.evaluate(() => document.body.innerText)
await writeFile(path.join(outDir, 'page-text.txt'), text, 'utf8')

// 可点击元素（原型的页面切换/泳道步骤）
const clickables = await page.evaluate(() =>
  Array.from(
    document.querySelectorAll(
      'button, [role="tab"], a, [data-page], [class*="tab"], [class*="nav"]',
    ),
  )
    .map((el, index) => ({
      index,
      tag: el.tagName.toLowerCase(),
      text: (el.textContent || '').trim().slice(0, 40),
      cls: String(el.className || '').slice(0, 80),
    }))
    .filter((item) => item.text.length > 0)
    .slice(0, 60),
)
await writeFile(path.join(outDir, 'clickables.json'), JSON.stringify(clickables, null, 2), 'utf8')

// 逐一点击看起来像「页面切换」的元素并截图
let index = 1
for (const item of clickables) {
  if (!/泳道|首页|论证|树|总览|观点|询问|深入/.test(item.text)) continue
  try {
    const locator = page.locator('button, [role="tab"], a').filter({ hasText: item.text }).first()
    if ((await locator.count()) === 0) continue
    await locator.click({ timeout: 3000 })
    await page.waitForTimeout(1200)
    await shoot(`0${index}-${item.text.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 12)}`)
    index += 1
    if (index > 8) break
  } catch {
    // 点不动就跳过
  }
}

await writeFile(
  path.join(outDir, 'report.json'),
  JSON.stringify({ shots, errors, clickables }, null, 2),
  'utf8',
)

await browser.close()
console.log('shots:', shots.join(', '))
console.log('errors:', errors.length ? errors.slice(0, 5) : 'none')
