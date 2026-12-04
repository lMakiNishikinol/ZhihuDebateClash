/** 应用级固定值。 */

/** 站点名称，用于页面标题与页头。 */
export const APP_NAME = '交锋'

/** 站点副标题。 */
export const APP_SUBTITLE = '圆桌探索'

/** 品牌短句，出现在页脚与圆桌桌面上。 */
export const APP_TAGLINE = '让不同的想法坐在一起'

/** 主题偏好的 localStorage 键，必须与 `index.html` 首屏引导脚本里的字符串一致。 */
export const THEME_STORAGE_KEY = 'zhihu-theme-mode'

/** 演示/预制数据的显式标注文案，任何展示预制内容的位置都必须出现。 */
export const DEMO_DATA_LABEL = '演示数据'

/** 站内主要导航项，布局与页脚共用。 */
export const PRIMARY_NAV_ITEMS = [{ label: '议题入口', to: '/' }] as const

/**
 * 刘看山动画素材。
 *
 * 文件来自 `资料/素材/刘看山/刘看山动态/`，已按 200×200 优化后放进
 * `public/static/images/kanshan/`。文件名保持 kebab-case。
 */
export const KANSHAN_IMAGES = {
  idle: '/static/images/kanshan/idle.gif',
  hello: '/static/images/kanshan/hello.gif',
  sway: '/static/images/kanshan/sway.gif',
  work: '/static/images/kanshan/work.gif',
  sleep: '/static/images/kanshan/sleep.gif',
  ball: '/static/images/kanshan/ball.gif',
} as const

export type KanshanImageName = keyof typeof KANSHAN_IMAGES

/**
 * 圆桌上角色的出场顺序。
 *
 * 观点数量不超过 4 个时全部上桌；更多观点时圆桌固定坐 4 位，
 * 其余观点通过右侧列表浏览（讨论记录里担心七八只会挤爆画面）。
 */
export const STAGE_SEATS: readonly KanshanImageName[] = ['idle', 'work', 'hello', 'sway']

/** 圆桌最多同时展示几个观点角色。 */
export const STAGE_MAX_VIEWPOINTS = STAGE_SEATS.length
