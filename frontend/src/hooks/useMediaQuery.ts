import { useCallback, useSyncExternalStore } from 'react'

const canMatchMedia = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'

/**
 * 订阅一条媒体查询的匹配结果。
 *
 * 用 `useSyncExternalStore` 直接订阅浏览器的 change 事件，
 * 不在 effect 里 setState，避免多余的级联渲染。
 * 浏览器或测试环境没有 `matchMedia`（jsdom 默认未实现）时恒为 `false`，
 * 让依赖它的主题与响应式逻辑在非浏览器环境里也能安全降级。
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (!canMatchMedia()) return () => {}

      const mediaQuery = window.matchMedia(query)
      mediaQuery.addEventListener('change', onStoreChange)

      return () => {
        mediaQuery.removeEventListener('change', onStoreChange)
      }
    },
    [query],
  )

  const getSnapshot = useCallback(() => {
    if (!canMatchMedia()) return false
    return window.matchMedia(query).matches
  }, [query])

  const getServerSnapshot = useCallback(() => false, [])

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
