import { useEffect, useRef } from 'react'
import { Outlet } from 'react-router'
import { useAuthStore } from '@/stores/auth/useAuthStore'
import styles from './MainLayout.module.css'

/**
 * 站点外壳。
 *
 * 原型里大厅和房间各有自己的顶栏（大厅是「交锋 / 探索大厅 / 关于这个样例」，
 * 房间是「← 大厅 / 交锋 ROUND TABLE / 观点档案 · 讨论导航」），所以外壳只负责
 * 跳过导航、内容出口和归因声明，顶栏由各页面自己渲染。
 */
export function MainLayout() {
  const refreshSession = useAuthStore((state) => state.refresh)
  const sessionRequested = useRef(false)

  useEffect(() => {
    if (sessionRequested.current) return
    sessionRequested.current = true
    void refreshSession()
  }, [refreshSession])

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        跳到主要内容
      </a>

      <main id="main-content" className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer} aria-hidden="true" />
    </div>
  )
}
