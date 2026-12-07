/* eslint-disable no-undef */
/**
 * 圆桌房间的布局闸门：桌面端必须一屏装下整张圆桌，中间舞台不滚、两栏各自滚。
 *
 * 需要先起前端（`npm run dev`，或 BASE 指定已跑的服务）：
 *   BASE=http://127.0.0.1:5199 TOPIC=大学毕业后应该先考研还是先工作？ npm run check:layout
 *
 * 只加载一次房间（一次分析），之后靠 resize 测多个桌面尺寸，避免重复消耗知乎额度。
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const base = process.env.BASE ?? 'http://127.0.0.1:5199'
const topic = process.env.TOPIC ?? '大学毕业后应该先考研还是先工作？'
const room = `${base}/topic/${encodeURIComponent(topic)}`

const DESKTOP = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
]

const log = []
const ok = (name, cond, extra = '') =>
  log.push(`${cond ? 'ok  ' : 'FAIL'} ${name}${extra ? ' → ' + extra : ''}`)

const browser = await chromium.launch({ channel: 'chrome' })
const page = await browser.newPage({ viewport: DESKTOP[0] })
const dir = `artifacts/layout/${new Date().toISOString().replace(/[:.]/g, '-')}`
mkdirSync(dir, { recursive: true })

await page.goto(room, { waitUntil: 'domcontentloaded' })
const seatButtons = page.getByRole('button', { name: /选择观点：/ })
await seatButtons.first().waitFor({ timeout: 300_000 })
const seatCount = await seatButtons.count()

/** CSS Modules 会给类名加后缀，用包含匹配拿元素 */
const measure = () =>
  page.evaluate(() => {
    const doc = document.documentElement
    const stage = document.querySelector('section[aria-labelledby="stage-title"]')
    const floor = stage?.querySelector('[class*="stageFloor"]') ?? null
    const seatItems = stage ? [...stage.querySelectorAll('[class*="seats"] > li')] : []
    const boxes = seatItems.map((el) => el.getBoundingClientRect())
    const floorBox = floor?.getBoundingClientRect() ?? null
    const archive = document.querySelector('#room-archive')
    return {
      pageScroll: doc.scrollHeight - doc.clientHeight,
      stageHeight: stage ? Math.round(stage.getBoundingClientRect().height) : 0,
      stageTop: stage ? Math.round(stage.getBoundingClientRect().top) : 0,
      stageScroll: floor ? floor.scrollHeight - floor.clientHeight : 0,
      floorOverflowY: floor ? getComputedStyle(floor).overflowY : 'n/a',
      seatCount: seatItems.length,
      lowestSeat: boxes.length ? Math.round(Math.max(...boxes.map((b) => b.bottom))) : 0,
      seatsInView: boxes.every((b) => b.top >= 0 && b.bottom <= window.innerHeight),
      seatsInsideFloor: floorBox
        ? boxes.every((b) => b.top >= floorBox.top - 1 && b.bottom <= floorBox.bottom + 1)
        : false,
      archiveOverflowY: archive ? getComputedStyle(archive).overflowY : 'n/a',
      viewportH: window.innerHeight,
    }
  })

for (const size of DESKTOP) {
  await page.setViewportSize(size)
  await page.waitForTimeout(700)
  const tag = `${size.width}x${size.height}`
  const m = await measure()

  ok(`${tag} 整页无纵向滚动`, m.pageScroll <= 0, `超出 ${m.pageScroll}px`)
  ok(
    `${tag} 全部 ${seatCount} 席落在视口内`,
    m.seatsInView,
    `最低座位底边 ${m.lowestSeat}/${m.viewportH}px`,
  )
  ok(`${tag} 座位没有被舞台裁掉`, m.seatsInsideFloor)
  ok(
    `${tag} 舞台自身不滚动`,
    m.floorOverflowY !== 'auto' && m.floorOverflowY !== 'scroll',
    `overflow-y: ${m.floorOverflowY}`,
  )
  ok(`${tag} 舞台高度足够`, m.stageHeight > 320, `舞台 ${m.stageHeight}px`)

  await page.screenshot({ path: `${dir}/room-${tag}.png` })
}

/* 侧栏滚动不能牵动舞台：滚到底再比一次舞台位置 */
const before = await measure()
await page.evaluate(() => {
  const archive = document.querySelector('#room-archive')
  if (archive) archive.scrollTop = archive.scrollHeight
})
await page.waitForTimeout(300)
const after = await measure()

ok(
  '滚动左栏后舞台位置不变',
  before.stageTop === after.stageTop,
  `${before.stageTop} → ${after.stageTop}`,
)
ok(
  '左栏可独立滚动（overflow-y: auto）',
  after.archiveOverflowY === 'auto',
  `overflow-y: ${after.archiveOverflowY}`,
)

await browser.close()
console.log(log.join('\n'))
const failed = log.some((line) => line.startsWith('FAIL'))
console.log('\n' + (failed ? 'FAIL' : 'PASS'))
console.log(`screenshots: ${dir}`)
process.exit(failed ? 1 : 0)
