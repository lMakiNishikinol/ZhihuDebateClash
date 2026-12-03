import { THEME_STORAGE_KEY } from '@/constants/app'

/** 用户可选择的主题偏好。`system` 跟随操作系统。 */
export type ThemeMode = 'light' | 'dark' | 'system'

/** 实际落到 `<html>` 上的主题。 */
export type ResolvedTheme = 'light' | 'dark'

const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system']

export function isThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value)
}

/** 把偏好解析成最终主题。 */
export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === 'system') return prefersDark ? 'dark' : 'light'
  return mode
}

/**
 * 取得存储对象。
 *
 * 显式传 `null` 表示「不要存储」（测试或隐私模式下使用）；
 * 传 `undefined` 才回退到 `window.localStorage`。
 * 部分浏览器在隐私模式下访问 localStorage 会抛异常，因此统一兜底为不可用。
 */
function getStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage

  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function readStoredTheme(storage?: Storage | null): ThemeMode {
  const target = getStorage(storage)
  if (!target) return 'system'

  try {
    const value = target.getItem(THEME_STORAGE_KEY)
    return isThemeMode(value) ? value : 'system'
  } catch {
    return 'system'
  }
}

export function writeStoredTheme(mode: ThemeMode, storage?: Storage | null): void {
  const target = getStorage(storage)
  if (!target) return

  try {
    target.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // 存储不可用不影响本次会话内的主题切换。
  }
}

/**
 * 把主题应用到根元素。
 *
 * 深色模式依赖 `globals.css` 里以 `.dark` 选择器声明的 CSS 变量，
 * 因此这里只切换类名与 `data-theme` 标记。
 */
export function applyTheme(resolved: ResolvedTheme, root?: HTMLElement | null): void {
  const target = root ?? (typeof document === 'undefined' ? null : document.documentElement)
  if (!target) return

  target.classList.toggle('dark', resolved === 'dark')
  target.dataset.theme = resolved
}
