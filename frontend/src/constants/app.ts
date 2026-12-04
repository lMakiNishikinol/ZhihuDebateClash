/** 应用级固定值。 */

/** 站点名称，用于页面标题与页头。 */
export const APP_NAME = '交锋'

/** 原型上品牌旁边的小字。 */
export const APP_SUBTITLE = '暂定名'

/** 主题偏好的 localStorage 键，必须与 `index.html` 首屏引导脚本里的字符串一致。 */
export const THEME_STORAGE_KEY = 'zhihu-theme-mode'

/** 演示/预制数据的显式标注文案，任何展示预制内容的位置都必须出现。 */
export const DEMO_DATA_LABEL = '演示数据'

/**
 * 站内主要导航项，与 PM 原型一致。
 *
 * 「我的论证图」在原型里就只是入口占位，后端还没有保存态，因此 `to` 为空时
 * 渲染成不可点击的待开放入口，而不是给一个死链。
 */
export const PRIMARY_NAV_ITEMS = [
  { label: '热榜争议', to: '/' },
  { label: '我的论证图', to: null, note: '待开放' },
] as const
