/** 应用级固定值。 */

/** 站点名称，用于页面标题与页头。 */
export const APP_NAME = '知乎黑客松 · 多元观点'

/** 主题偏好的 localStorage 键，必须与 `index.html` 首屏引导脚本里的字符串一致。 */
export const THEME_STORAGE_KEY = 'zhihu-theme-mode'

/** 演示/预制数据的显式标注文案，任何展示预制内容的位置都必须出现。 */
export const DEMO_DATA_LABEL = '演示数据'

/** 站内主要导航项，布局与页脚共用。 */
export const PRIMARY_NAV_ITEMS = [{ label: '议题入口', to: '/' }] as const
