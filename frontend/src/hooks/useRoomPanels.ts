import { useCallback, useMemo, useState } from 'react'

export type NavTab = 'compass' | 'tree'

/**
 * 房间的纯 UI 状态：两侧栏开合、右栏 tab、询问展开。
 *
 * 抽出来的目的不是省代码，而是让「面板状态」与「数据状态」分开——
 * 它不依赖任何接口，改版时基本不用动。
 */
export function useRoomPanels() {
  const [showArchive, setShowArchive] = useState(true)
  const [showNav, setShowNav] = useState(true)
  const [navTab, setNavTab] = useState<NavTab>('compass')
  const [askOpen, setAskOpen] = useState(false)

  const toggleArchive = useCallback(() => setShowArchive((value) => !value), [])
  const toggleNav = useCallback(() => setShowNav((value) => !value), [])
  const toggleAsk = useCallback(() => setAskOpen((value) => !value), [])
  const selectCompass = useCallback(() => setNavTab('compass'), [])
  const selectTree = useCallback(() => setNavTab('tree'), [])

  // 回调身份稳定，房间页与子组件的 memo 才真正生效
  return useMemo(
    () => ({
      showArchive,
      showNav,
      navTab,
      askOpen,
      toggleArchive,
      toggleNav,
      toggleAsk,
      selectCompass,
      selectTree,
    }),
    [
      showArchive,
      showNav,
      navTab,
      askOpen,
      toggleArchive,
      toggleNav,
      toggleAsk,
      selectCompass,
      selectTree,
    ],
  )
}
