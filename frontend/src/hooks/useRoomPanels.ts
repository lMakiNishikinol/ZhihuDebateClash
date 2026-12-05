import { useCallback, useEffect, useMemo, useState } from 'react'

export type NavTab = 'compass' | 'tree'

/** 左栏两个功能：查看观点 / 看山对话 */
export type ArchiveTab = 'view' | 'chat'

/**
 * 窄屏（≤1024）两侧栏是盖在舞台上的抽屉：默认收起，一次只开一边，
 * 舞台拿满宽度。桌面三栏各就各位。这里只读一次 matchMedia，不跟窗口实时联动。
 */
function useCompactPanels(): boolean {
  const [compact] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
    return window.matchMedia('(max-width: 1024px)').matches
  })
  return compact
}

/**
 * 房间的纯 UI 状态：两侧栏开合、右栏 tab。
 *
 * 抽出来的目的不是省代码，而是让「面板状态」与「数据状态」分开——
 * 它不依赖任何接口，改版时基本不用动。
 */
export function useRoomPanels() {
  const compact = useCompactPanels()
  const [showArchive, setShowArchive] = useState(!compact)
  const [showNav, setShowNav] = useState(!compact)
  const [navTab, setNavTab] = useState<NavTab>('compass')
  const [archiveTab, setArchiveTab] = useState<ArchiveTab>('view')

  const toggleArchive = useCallback(() => {
    setShowArchive((value) => !value)
    setArchiveTab('view')
    if (compact) setShowNav(false)
  }, [compact])

  const toggleNav = useCallback(() => {
    setShowNav((value) => !value)
    if (compact) setShowArchive(false)
  }, [compact])

  // 抽屉是模态性质的：Esc 收起，键盘用户不必去摸顶栏
  useEffect(() => {
    if (!compact) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setShowArchive(false)
      setShowNav(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [compact])

  const selectCompass = useCallback(() => setNavTab('compass'), [])
  const selectTree = useCallback(() => setNavTab('tree'), [])

  // 回调身份稳定，房间页与子组件的 memo 才真正生效
  return useMemo(
    () => ({
      compact,
      showArchive,
      showNav,
      navTab,
      archiveTab,
      setArchiveTab,
      toggleArchive,
      toggleNav,
      selectCompass,
      selectTree,
    }),
    [
      compact,
      showArchive,
      showNav,
      navTab,
      archiveTab,
      toggleArchive,
      toggleNav,
      selectCompass,
      selectTree,
    ],
  )
}
