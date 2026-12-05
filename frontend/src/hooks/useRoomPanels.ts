import { useCallback, useEffect, useState } from 'react'
import { useMediaQuery } from './useMediaQuery'

type Drawer = 'archive' | 'nav'
type ArchiveTab = 'view' | 'chat'

export function useRoomPanels() {
  const compact = useMediaQuery('(max-width: 1024px)')
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [archiveOpen, setArchiveOpen] = useState(true)
  const [navOpen, setNavOpen] = useState(true)
  const [archiveTab, setArchiveTab] = useState<ArchiveTab>('view')

  const openArchive = useCallback(() => {
    setArchiveTab('view')
    if (compact) setDrawer('archive')
    else setArchiveOpen(true)
  }, [compact])

  const toggleArchive = useCallback(() => {
    setArchiveTab('view')
    if (compact) setDrawer((current) => (current === 'archive' ? null : 'archive'))
    else setArchiveOpen((open) => !open)
  }, [compact])

  const toggleNav = useCallback(() => {
    if (compact) setDrawer((current) => (current === 'nav' ? null : 'nav'))
    else setNavOpen((open) => !open)
  }, [compact])

  useEffect(() => {
    if (!compact || !drawer) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawer(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [compact, drawer])

  return {
    compact,
    showArchive: compact ? drawer === 'archive' : archiveOpen,
    showNav: compact ? drawer === 'nav' : navOpen,
    archiveTab,
    setArchiveTab,
    openArchive,
    toggleArchive,
    toggleNav,
  }
}
