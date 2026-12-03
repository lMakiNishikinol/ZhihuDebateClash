import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  applyTheme,
  readStoredTheme,
  resolveTheme,
  writeStoredTheme,
  type ResolvedTheme,
  type ThemeMode,
} from '@/lib/theme'
import { useMediaQuery } from './useMediaQuery'

interface ThemeContextValue {
  /** 用户偏好（light / dark / system）。 */
  mode: ThemeMode
  /** 当前真正生效的主题。 */
  resolved: ResolvedTheme
  setMode: (mode: ThemeMode) => void
  /** 在浅色与深色之间切换（从 system 切换时以当前生效主题为起点）。 */
  toggleMode: () => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const DARK_MEDIA_QUERY = '(prefers-color-scheme: dark)'

/**
 * 主题提供者。
 *
 * 首屏的 `.dark` 类由 `index.html` 里的引导脚本提前设置，避免刷新时闪白；
 * 这里负责后续的用户切换、系统偏好联动与持久化。
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const prefersDark = useMediaQuery(DARK_MEDIA_QUERY)
  const [mode, setModeState] = useState<ThemeMode>(() => readStoredTheme())

  const resolved = resolveTheme(mode, prefersDark)

  useEffect(() => {
    applyTheme(resolved)
  }, [resolved])

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next)
    writeStoredTheme(next)
  }, [])

  const toggleMode = useCallback(() => {
    const next: ThemeMode = resolveTheme(mode, prefersDark) === 'dark' ? 'light' : 'dark'
    setMode(next)
  }, [mode, prefersDark, setMode])

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolved, setMode, toggleMode }),
    [mode, resolved, setMode, toggleMode],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) {
    throw new Error('useTheme 必须在 ThemeProvider 内使用。')
  }
  return value
}
