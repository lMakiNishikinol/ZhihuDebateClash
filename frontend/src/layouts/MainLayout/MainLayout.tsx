import { Moon, Sun } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/ui/Button/Button'
import { env } from '@/config/env'
import { APP_NAME, PRIMARY_NAV_ITEMS } from '@/constants/app'
import { useTheme } from '@/hooks/useTheme'
import styles from './MainLayout.module.css'

/**
 * 站点主布局：页头、内容容器与页脚。
 *
 * 只负责骨架层面的结构与导航，不做页面级视觉；
 * 页面通过 `Outlet` 注入，错误由根路由的 `errorElement` 接管。
 */
export function MainLayout() {
  const { resolved, toggleMode } = useTheme()
  const isDark = resolved === 'dark'

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        跳到主要内容
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <NavLink className={styles.brand} to="/">
            {APP_NAME}
          </NavLink>

          <nav className={styles.nav} aria-label="主导航">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <NavLink key={item.to} className={styles.navLink} to={item.to} end>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className={styles.actions}>
            {env.useMockApi ? (
              <span className={styles.modeFlag} title="没有配置后端时默认使用本地演示数据">
                演示模式
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleMode}
              aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
            >
              {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content" className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        <p>本项目展示的观点为演示性归纳，不代表知乎全部观点；来源以原回答为准。</p>
      </footer>
    </div>
  )
}
