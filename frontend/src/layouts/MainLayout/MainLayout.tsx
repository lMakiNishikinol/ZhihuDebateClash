import { useEffect } from 'react'
import { LogOut, Moon, Sun } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { getZhihuLoginUrl } from '@/api/auth'
import { Button } from '@/components/ui/Button/Button'
import { APP_NAME, APP_SUBTITLE, APP_TAGLINE, PRIMARY_NAV_ITEMS } from '@/constants/app'
import { useTheme } from '@/hooks/useTheme'
import { useAuthStore } from '@/stores/auth/useAuthStore'
import styles from './MainLayout.module.css'

/**
 * 站点主布局：页头、内容容器与页脚。
 *
 * 只负责骨架层面的结构与导航，不做页面级视觉；
 * 页面通过 `Outlet` 注入，错误由根路由的 `errorElement` 接管。
 *
 * 登录入口是「可选增强」：后端没配置 OAuth 时 `oauthAvailable` 为 false，
 * 这里不显示入口，不影响提问、推荐与分析主流程（交接文档 7.1、10）。
 */
export function MainLayout() {
  const { resolved, toggleMode } = useTheme()
  const { status, user, oauthAvailable, refresh, logout } = useAuthStore()
  const isDark = resolved === 'dark'

  useEffect(() => {
    if (status === 'unknown') void refresh()
  }, [status, refresh])

  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        跳到主要内容
      </a>

      <header className={styles.header}>
        <div className={styles.headerInner}>
          <NavLink className={styles.brand} to="/">
            <span className={styles.brandMark}>{APP_NAME}</span>
            <span className={styles.brandSub}>{APP_SUBTITLE}</span>
          </NavLink>

          <span className={styles.tagline}>{APP_TAGLINE}</span>

          <nav className={styles.nav} aria-label="主导航">
            {PRIMARY_NAV_ITEMS.map((item) => (
              <NavLink key={item.to} className={styles.navLink} to={item.to} end>
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className={styles.actions}>
            {status === 'authenticated' && user ? (
              <>
                <span className={styles.userName} title={user.headline}>
                  {user.fullname}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void logout()
                  }}
                >
                  <LogOut aria-hidden="true" />
                  退出
                </Button>
              </>
            ) : status === 'anonymous' && oauthAvailable ? (
              <Button asChild variant="outline" size="sm">
                <a href={getZhihuLoginUrl()}>登录知乎</a>
              </Button>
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
        <p>
          观点由 AI 从知乎内容摘要归纳，不是答主原话，也不代表知乎全部观点；每条结论请点开原文核对。
        </p>
        <p className={styles.footerMeta}>
          {APP_NAME} · {APP_SUBTITLE} — {APP_TAGLINE}
        </p>
      </footer>
    </div>
  )
}
