/* eslint-disable no-undef */
/**
 * 观点罗盘焦点框回归（issue #11）。
 *
 * 复现路径：圆桌房间 → 右侧「观点罗盘」→ 鼠标点扇区。
 * 期望：鼠标点击后扇区只沿自身轮廓有填充/描边，不再出现 UA 焦点框（issue 里的金色矩形）；
 * 键盘 Tab 聚焦时仍有沿轮廓的金色描边；0.7～2 倍缩放下都不遮挡相邻扇区。
 *
 * 需要先起服务：npm run dev（默认 5199），或用 BASE 指定：
 *   BASE=http://127.0.0.1:5173 node scripts/verify-compass-focus.mjs
 *
 * 房间页要有分析结果才渲染罗盘，这里用 Playwright 拦截 /api/** 喂固定数据，不依赖后端。
 * 产物：artifacts/compass-focus/（截图 + report.json）。
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = process.env.BASE ?? 'http://127.0.0.1:5199'
const OUT = 'artifacts/compass-focus'
const now = '2026-12-07T00:00:00.000Z'
const ROOM = '/topic/demo'
const ROOM_DEEP = '/topic/demo/v1'

/* ---------------------------------------------------------------- */
/* 房间页需要的固定分析结果（结构与 RoundtableAnalysis 一致）          */
/* ---------------------------------------------------------------- */
const analysis = {
  sessionId: 'acceptance_issue11',
  mode: 'mock',
  topic: { query: 'demo' },
  summary: '这个议题可以从目标行业、实践经验和个人条件三个角度继续判断。',
  viewpoints: [
    {
      id: 'v1',
      label: '优先考研',
      summary: '如果目标岗位存在学历门槛，考研可能带来更多选择。',
      confidence: 0.82,
      sourceIds: ['s1'],
      subViewpoints: [
        {
          id: 'sv1',
          label: '学历门槛',
          summary: '部分岗位会把学历作为筛选条件。',
          arguments: [{ text: '部分岗位会把学历作为筛选条件。', sourceIds: ['s1'] }],
          conditions: ['目标行业重视学历'],
          risks: ['投入时间较长'],
          sourceIds: ['s1'],
          confidence: 0.8,
        },
        {
          id: 'sv2',
          label: '转行成本',
          summary: '工作后转行的成本通常高于应届读书。',
          arguments: [{ text: '工作后转行成本更高。', sourceIds: ['s2'] }],
          conditions: ['计划换行业'],
          risks: ['机会成本'],
          sourceIds: ['s2'],
          confidence: 0.6,
        },
      ],
    },
    {
      id: 'v2',
      label: '直接工作',
      summary: '先积累实践经验，再按需要决定是否回炉。',
      confidence: 0.7,
      sourceIds: ['s2'],
      subViewpoints: [
        {
          id: 'sv3',
          label: '实践经验',
          summary: '实践能更快暴露真实兴趣与能力边界。',
          arguments: [{ text: '实践能更快暴露真实兴趣。', sourceIds: ['s2'] }],
          conditions: ['目标岗位不以学历筛选'],
          risks: ['起薪较低'],
          sourceIds: ['s2'],
          confidence: 0.75,
        },
      ],
    },
    {
      id: 'v3',
      label: '看行业选择',
      summary: '不同行业对学历与实践的权重差别很大。',
      confidence: 0.5,
      sourceIds: [],
      subViewpoints: [
        {
          id: 'sv4',
          label: '行业差异',
          summary: '同一学历在不同行业里的议价能力不同。',
          arguments: [],
          conditions: [],
          risks: [],
          sourceIds: [],
          confidence: 0.4,
        },
      ],
    },
  ],
  sources: [
    {
      id: 's1',
      title: '学历是不是硬门槛',
      url: 'https://www.zhihu.com/question/1/answer/1',
      excerpt: '招聘侧的真实筛选标准。',
    },
    {
      id: 's2',
      title: '工作几年后还能考研吗',
      url: 'https://www.zhihu.com/question/2/answer/2',
      excerpt: '在职备考的时间成本。',
    },
  ],
  warnings: ['观点由 AI 归纳，请核对原文。'],
  retrieval: { requestedBudget: 30, collectedSources: 2, providerLimitApplied: false },
  generatedAt: now,
}

const job = {
  jobId: 'job_issue11',
  status: 'succeeded',
  query: 'demo',
  retrievalBudget: 30,
  progress: { stage: 'analyzing', collectedSources: 2, targetSources: 30 },
  result: analysis,
  createdAt: now,
  updatedAt: now,
}

const GOLD_SOFT = 'rgb(255, 224, 175)' // --room-gold-soft #ffe0af

mkdirSync(OUT, { recursive: true })
const results = []
const ok = (name, cond, detail = '') => {
  results.push({ name, pass: Boolean(cond), detail })
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail ? ' -> ' + detail : ''}`)
}

const browser = await chromium.launch({ channel: 'chrome' })
const chromeVersion = browser.version()
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
const page = await context.newPage()

// 只拦真正的接口调用：开发服务器的 /src/api/*.ts 不能被拦
await page.route(
  (url) => url.pathname.startsWith('/api/'),
  async (route) => {
    const path = new URL(route.request().url()).pathname
    const json = (body, status = 200) =>
      route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })
    if (path.startsWith('/api/roundtables/analyze/jobs')) return json(job)
    if (path.startsWith('/api/topics/related-posts'))
      return json({ mode: 'fallback', query: 'demo', generatedAt: now, items: [] })
    if (path.startsWith('/api/auth/zhihu/session'))
      return json({ authenticated: false, oauthAvailable: false })
    return json({ code: 'ENDPOINT_NOT_FOUND' }, 404)
  },
)

const compassPaths = () => page.locator('svg[aria-label="全局观点罗盘"] path[role]')

async function openRoom(path = ROOM) {
  await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
  await compassPaths().first().waitFor({ timeout: 20_000 })
  await page.waitForTimeout(500)
}

/** 找一个真的命中该扇区的屏幕坐标（扇区是环形，外接矩形中心常落在空处） */
async function hitPoint(locator) {
  return locator.evaluate((el) => {
    const rect = el.ownerSVGElement.getBoundingClientRect()
    for (let y = rect.top + 2; y < rect.bottom - 2; y += 2) {
      for (let x = rect.left + 2; x < rect.right - 2; x += 2) {
        if (document.elementFromPoint(x, y) === el) return { x, y }
      }
    }
    return null
  })
}

/** 用真实鼠标点击扇区内部的一个点（不用 locator.click，避免点到外接矩形的空处） */
async function clickSector(locator) {
  const point = await hitPoint(locator)
  if (!point) throw new Error('扇区没有可点击的像素：' + (await locator.getAttribute('aria-label')))
  await page.mouse.click(point.x, point.y)
  await page.waitForTimeout(450)
}

/** 当前焦点元素的计算样式与焦点态 */
const activeState = () =>
  page.evaluate(() => {
    const el = document.activeElement
    if (!el) return null
    const cs = getComputedStyle(el)
    return {
      tag: el.tagName,
      role: el.getAttribute('role'),
      label: el.getAttribute('aria-label'),
      focus: el.matches(':focus'),
      focusVisible: el.matches(':focus-visible'),
      outlineStyle: cs.outlineStyle,
      outlineWidth: cs.outlineWidth,
      outlineColor: cs.outlineColor,
      stroke: cs.stroke,
      strokeWidth: cs.strokeWidth,
      filter: cs.filter,
    }
  })

/** 同一裁切区域里「有焦点 / 无焦点」两张截图逐字节比较：一致 = 焦点没额外画出任何图形 */
async function focusPaintsPixels(locator, name) {
  const box = await locator.boundingBox()
  const clip = {
    x: Math.max(0, Math.floor(box.x - 12)),
    y: Math.max(0, Math.floor(box.y - 12)),
    width: Math.ceil(box.width + 24),
    height: Math.ceil(box.height + 24),
  }
  await page.screenshot({ path: `${OUT}/${name}-focus.png`, clip })
  await page.evaluate(() => document.activeElement?.blur())
  await page.waitForTimeout(350)
  await page.screenshot({ path: `${OUT}/${name}-blur.png`, clip })
  return !readFileSync(`${OUT}/${name}-focus.png`).equals(readFileSync(`${OUT}/${name}-blur.png`))
}

const zoomOf = () =>
  page
    .locator('div[style*="--map-zoom"]')
    .first()
    .evaluate((el) => getComputedStyle(el).getPropertyValue('--map-zoom').trim())

/** 键盘激活缩放按钮：放大到 2 倍时，放大的罗盘会盖住「＋」，鼠标点不到 */
async function pressButton(locator, times) {
  await locator.focus()
  for (let i = 0; i < times; i++) {
    await page.keyboard.press('Enter')
    await page.waitForTimeout(80)
  }
  await page.waitForTimeout(400)
}

/* ================================================================ */
/* 1. 鼠标点击扇区：不再出现焦点框                                    */
/* ================================================================ */
await openRoom(ROOM)
ok(
  '罗盘渲染出可聚焦扇区',
  (await compassPaths().count()) >= 4,
  `${await compassPaths().count()} 个`,
)

// 第 1 层全是 role=link，点一下应当进入主观点分支（顺带证明鼠标点击仍能跳路由）
await clickSector(page.getByRole('link', { name: /^优先考研，/ }))
ok('鼠标点击扇区仍能进入主观点分支', page.url().endsWith(ROOM_DEEP), page.url())

// 第 2 层：v1 下面的子扇区是 role=button，点击只换观点、不换路由，焦点留在扇区上
await openRoom(ROOM_DEEP)
const sub = page.getByRole('button', { name: /^学历门槛，/ })
await clickSector(sub)
const mouseState = await activeState()
ok('鼠标点击后扇区仍拿到焦点', mouseState?.tag === 'path' && mouseState?.focus, mouseState?.label)
ok(
  '鼠标焦点不再使用 UA 焦点框（outline-style: none）',
  mouseState?.outlineStyle === 'none',
  mouseState?.outlineStyle,
)
ok(
  '鼠标焦点不触发键盘焦点描边（:focus-visible 未命中）',
  mouseState?.focusVisible === false,
  `focusVisible=${mouseState?.focusVisible}`,
)
await page.screenshot({ path: `${OUT}/desktop-1280x800-after-click.png` })
await page
  .locator('svg[aria-label="全局观点罗盘"]')
  .first()
  .screenshot({
    path: `${OUT}/compass-after-click.png`,
  })
ok(
  '鼠标焦点没有画出矩形/额外图形（聚焦与失焦截图逐字节一致）',
  !(await focusPaintsPixels(sub, 'mouse-click-sector')),
)

// 相邻扇区没有被盖住：仍然由它自己接到指针
const neighbour = page.getByRole('button', { name: /^转行成本，/ })
const neighbourPoint = await hitPoint(neighbour)
ok(
  '相邻扇区仍能被指针命中',
  Boolean(neighbourPoint) &&
    (await neighbour.evaluate(
      (el, p) => document.elementFromPoint(p.x, p.y) === el,
      neighbourPoint,
    )),
)

// 中心「议题」也是可聚焦的 SVG <g>：之前点它会出现包住整组的金色方框
const center = page.locator('svg[aria-label="全局观点罗盘"] g[role]').first()
const centerBox = await center.boundingBox()
await page.mouse.click(centerBox.x + centerBox.width / 2, centerBox.y + centerBox.height / 2)
await page.waitForTimeout(450)
const centerState = await activeState()
ok('中心入口点击后 outline 也归零', centerState?.outlineStyle === 'none', centerState?.outlineStyle)
ok(
  '中心入口点击没有画出方框（聚焦与失焦截图逐字节一致）',
  !(await focusPaintsPixels(center, 'mouse-click-center')),
)

/* ================================================================ */
/* 2. 键盘 Tab 聚焦：仍要有沿轮廓的焦点描边                            */
/* ================================================================ */
await openRoom(ROOM)
// 先用鼠标点一下模式按钮、再用 Tab 走键盘路径，模拟真实键盘用户
await page.getByRole('button', { name: '观点罗盘' }).click()
let tabbed = null
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Tab')
  await page.waitForTimeout(140)
  const state = await activeState()
  if (state?.tag === 'path' && state.role) {
    tabbed = state
    break
  }
}
ok('Tab 能到达罗盘扇区', Boolean(tabbed), tabbed?.label ?? '未到达')
// 描边有 200ms 过渡，等它走完再读颜色，避免读到过渡中间值
await page.waitForTimeout(400)
const tabbedSettled = await activeState()
ok('键盘焦点匹配 :focus-visible', Boolean(tabbedSettled?.focusVisible))
ok('键盘焦点也不走 UA 焦点框', tabbedSettled?.outlineStyle === 'none', tabbedSettled?.outlineStyle)
ok(
  '键盘焦点描边沿扇区轮廓且用 --room-gold-soft',
  tabbedSettled?.stroke === GOLD_SOFT && tabbedSettled?.strokeWidth === '3px',
  `${tabbedSettled?.stroke} / ${tabbedSettled?.strokeWidth}`,
)
ok(
  '键盘焦点带轮廓外发光',
  String(tabbedSettled?.filter).includes('drop-shadow'),
  tabbedSettled?.filter,
)
await page.screenshot({ path: `${OUT}/desktop-1280x800-tab-focus.png` })
await page
  .locator('svg[aria-label="全局观点罗盘"]')
  .first()
  .screenshot({
    path: `${OUT}/compass-tab-focus.png`,
  })

/* ================================================================ */
/* 3. Enter / Space 仍然能激活并跳路由                                */
/* ================================================================ */
await openRoom(ROOM)
await page.getByRole('button', { name: '观点罗盘' }).click()
for (let i = 0; i < 4; i++) {
  await page.keyboard.press('Tab')
  await page.waitForTimeout(120)
  if ((await activeState())?.tag === 'path') break
}
await page.keyboard.press('Enter')
await page.waitForTimeout(800)
ok('Enter 激活扇区并跳到主观点分支', page.url().endsWith(ROOM_DEEP), page.url())

await openRoom(ROOM)
await page.getByRole('button', { name: '观点罗盘' }).click()
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('Tab')
  await page.waitForTimeout(140)
}
const spaceTarget = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))
await page.keyboard.press('Space')
await page.waitForTimeout(800)
ok('Space 激活扇区并跳到对应座位', page.url().includes('seat='), `${spaceTarget} -> ${page.url()}`)

/* ================================================================ */
/* 4. 0.7x / 1x / 1.4x / 1.6x / 2x：焦点样式不越界、不遮挡相邻扇区      */
/* ================================================================ */
// 缩放按钮步长 0.2、区间 [0.7, 2]，因此 1.5 不是可达状态，用 1.4 与 1.6 夹住它
const zoomPlan = [
  { label: '0.7', apply: () => pressButton(page.locator('button[aria-label="缩小罗盘"]'), 4) },
  { label: '1', apply: () => page.waitForTimeout(100) },
  { label: '1.4', apply: () => pressButton(page.locator('button[aria-label="放大罗盘"]'), 2) },
  { label: '1.6', apply: () => pressButton(page.locator('button[aria-label="放大罗盘"]'), 3) },
  { label: '2', apply: () => pressButton(page.locator('button[aria-label="放大罗盘"]'), 9) },
]

for (const { label, apply } of zoomPlan) {
  await openRoom(ROOM_DEEP)
  await apply()
  const zoom = await zoomOf()
  // 按钮是 0.2 步进累加，1.6 会落到 1.5999999999999999，按容差比较
  ok(`缩放到 ${label}x`, Math.abs(Number(zoom) - Number(label)) < 0.01, zoom)

  await clickSector(page.getByRole('button', { name: /^学历门槛，/ }))
  const state = await activeState()
  ok(`${label}x 下点中的是扇区`, state?.tag === 'path', state?.label)
  ok(`${label}x 下聚焦扇区 outline 仍为 none`, state?.outlineStyle === 'none', state?.outlineStyle)
  ok(
    `${label}x 下罗盘没有把页面撑出横向滚动`,
    (await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 2,
  )
  const neighbourPoint = await hitPoint(page.getByRole('button', { name: /^转行成本，/ }))
  ok(
    `${label}x 下相邻扇区仍能被指针命中`,
    Boolean(neighbourPoint) &&
      (await page
        .getByRole('button', { name: /^转行成本，/ })
        .evaluate((el, p) => document.elementFromPoint(p.x, p.y) === el, neighbourPoint)),
  )
  await page.screenshot({ path: `${OUT}/desktop-1280x800-zoom-${label}x.png` })
}

await browser.close()

const failed = results.filter((item) => !item.pass)
writeFileSync(
  `${OUT}/report.json`,
  JSON.stringify(
    {
      issue: 11,
      base,
      chromeVersion,
      checkedAt: new Date().toISOString(),
      viewport: '1280x800',
      zoomLevels: zoomPlan.map(({ label }) => label),
      note: '缩放步长 0.2、区间 [0.7, 2]；1.5 不是可达状态，用 1.4 / 1.6 覆盖',
      results,
      verdict: failed.length === 0 ? 'PASS' : 'FAIL',
    },
    null,
    2,
  ),
)
console.log(
  `\n${failed.length ? 'FAIL' : 'PASS'} ${results.length - failed.length}/${results.length}`,
)
process.exit(failed.length ? 1 : 0)
