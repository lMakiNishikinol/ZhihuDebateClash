/* eslint-disable no-undef */
/**
 * 交互冒烟：把「换层 / 左右栏 / 看山对话 / 罗盘直达 / 窄屏抽屉」走一遍。
 *
 * 需要先起服务：`npm run dev`（默认 5199），或用 BASE 指定：
 *   BASE=http://127.0.0.1:5173 npm run smoke:interactions
 * 不复用 verify:page 的截图与元素断言，这里只验证点击后的状态与路由。
 */
import { chromium } from 'playwright'

const base = process.env.BASE ?? 'http://127.0.0.1:5199'
const topic = '年轻人第一份工作应该选稳定的还是有机会的'
const room = `/topic/${topic}`

const log = []
const ok = (name, cond, extra = '') =>
  log.push(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? ' → ' + extra : ''}`)
const path = (url) => decodeURIComponent(new URL(url).pathname)
const url = (p) => `${base}${encodeURI(p)}`

const browser = await chromium.launch({ channel: 'chrome' })

/* 桌面：换层、左栏两 tab、罗盘直达 */
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto(url(room), { waitUntil: 'networkidle' })
await page.waitForTimeout(2600)

await page.locator('a:text-matches("展开 \\\\d+ 个子观点")').first().click()
await page.waitForTimeout(1200)
ok('展开子观点进第 2 层', path(page.url()) === `${room}/v1`, path(page.url()))
ok('第 2 层显示子观点标签', (await page.getByText(/第 2 层 · .+ 的子观点/).count()) > 0)

await page.locator('a:text-matches("上一层")').first().click()
await page.waitForTimeout(1200)
ok('上一层回到第 1 层', path(page.url()) === room, path(page.url()))

await page.getByRole('tab', { name: '看山对话' }).click()
await page.waitForTimeout(300)
ok('看山对话可打开', (await page.locator('#kanshan-input').count()) === 1)
await page.getByRole('tab', { name: '查看观点' }).click()
await page.waitForTimeout(300)
ok('切回查看观点', (await page.locator('#room-archive h2').count()) === 1)

const center = page.locator('#room-nav g[role="link"]').first()
await center.click()
await page.waitForTimeout(1000)
ok('点罗盘中心回议题全景', path(page.url()) === room, path(page.url()))

const sector = page.locator('#room-nav path[role="link"]').first()
const href = decodeURIComponent((await sector.getAttribute('data-href')) ?? '')
await sector.click()
await page.waitForTimeout(1000)
ok('罗盘色块直达该层', path(page.url()) === href, path(page.url()))
await page.close()

/* 窄屏：抽屉、遮罩、Esc */
const narrow = await browser.newPage({ viewport: { width: 900, height: 760 } })
await narrow.goto(url(room), { waitUntil: 'networkidle' })
await narrow.waitForTimeout(2400)
ok(
  '窄屏默认收起两侧栏',
  (await narrow.locator('#room-archive').count()) === 0 &&
    (await narrow.locator('#room-nav').count()) === 0,
)
await narrow.getByRole('button', { name: '观点档案', exact: true }).click()
await narrow.waitForTimeout(300)
ok(
  '抽屉可打开且带遮罩',
  (await narrow.locator('#room-archive').count()) === 1 &&
    (await narrow.locator('[aria-label="关闭侧栏"]').count()) === 1,
)
await narrow.keyboard.press('Escape')
await narrow.waitForTimeout(300)
ok('Esc 收起抽屉', (await narrow.locator('#room-archive').count()) === 0)
ok(
  '窄屏无横向溢出',
  (await narrow.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) === 0,
)
await narrow.close()
await browser.close()

console.log(log.join('\n'))
const failed = log.some((line) => line.startsWith('FAIL'))
console.log('\n' + (failed ? 'FAIL' : 'PASS'))
process.exit(failed ? 1 : 0)
