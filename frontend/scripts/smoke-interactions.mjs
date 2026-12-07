/* eslint-disable no-undef */
/**
 * 交互冒烟：把「换层 / 左右栏 / 看山对话 / 罗盘直达 / 窄屏抽屉」走一遍。
 *
 * 需要先起服务：`npm run dev`（默认 5199），或用 BASE 指定：
 *   BASE=http://127.0.0.1:5173 npm run smoke:interactions
 * 不复用 verify:page 的截图与元素断言，这里只验证点击后的状态与路由。
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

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
const archive = page.locator('#room-archive')
await archive.getByRole('heading', { name: '本桌观点总览' }).waitFor()
const seats = page.getByRole('button', { name: /选择观点：/ })
ok(
  '进入议题时三席未预选',
  (await seats.count()) === 3 && (await page.locator('li[data-active="true"]').count()) === 0,
)
await page.getByRole('button', { name: '选择观点：先工作' }).click()
await archive.getByRole('heading', { name: '先工作' }).waitFor()
ok('点击中间席位只换档案', path(page.url()) === room)
await page.getByRole('button', { name: '子观点树' }).click()
await page.getByRole('link', { name: /^视情况\s*1$/ }).click()
await archive.getByRole('heading', { name: '视情况 · 子观点总览' }).waitFor()
ok('子观点树点主观点直接进那一层', path(page.url()) === room + '/v3')
await page.getByRole('button', { name: '观点罗盘' }).click()
await page.getByRole('link', { name: /^优先考研，/ }).click()
await archive.getByRole('heading', { name: '优先考研 · 子观点总览' }).waitFor()
ok('罗盘进入主观点分支并显示总览', path(page.url()) === room + '/v1')
await page.getByRole('button', { name: '选择观点：学历门槛' }).click()
await archive.getByRole('heading', { name: '学历门槛' }).waitFor()
ok(
  '子观点档案与席位同时切换',
  (await page.getByRole('button', { name: '选择观点：学历门槛' }).getAttribute('aria-pressed')) ===
    'true',
)
await page.getByRole('tab', { name: '看山对话' }).click()
ok('选择席位后可打开看山对话', (await page.locator('#kanshan-input').count()) === 1)

/* 看山对话真的能拿到回答：发送一句，等带引用编号的回复出现 */
await page.getByLabel('写下追问').fill('这个观点的依据是什么？')
await page.getByRole('button', { name: '发送' }).click()
const reply = page.locator('#room-archive').getByRole('link', { name: /\[s\d\]/ })
await reply.first().waitFor({ timeout: 25_000 })
ok('看山对话返回带来源引用的回答', (await reply.count()) > 0)
const shotDir = `artifacts/smoke-interactions/${new Date().toISOString().replace(/[:.]/g, '-')}`
mkdirSync(shotDir, { recursive: true })
await page.screenshot({ path: `${shotDir}/kanshan-chat.png`, fullPage: false })

await page.getByRole('link', { name: /回到议题全景/ }).click()
await archive.getByRole('heading', { name: '本桌观点总览' }).waitFor()
const childSector = page.getByRole('link', { name: /^实践反馈，/ })
const childBounds = await childSector.boundingBox()
if (!childBounds) throw new Error('子观点扇区没有渲染')
// 环形扇区的矩形中心落在内圈，点击外环的弧线内侧。
await childSector.click({ position: { x: childBounds.width / 2, y: childBounds.height - 8 } })
await archive.getByRole('heading', { name: '实践反馈' }).waitFor()
ok(
  '罗盘直达另一分支的指定子观点',
  path(page.url()) === room + '/v2' && new URL(page.url()).search === '?seat=sv2',
)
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
