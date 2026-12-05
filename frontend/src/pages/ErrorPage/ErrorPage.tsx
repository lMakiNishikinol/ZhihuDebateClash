import { useEffect, useRef } from 'react'
import { isRouteErrorResponse, NavLink, useLocation, useRouteError } from 'react-router'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import styles from './ErrorPage.module.css'

/**
 * 路由级兜底：路径不存在、或懒加载的页面块没取下来时落到这里。
 * 视觉跟大厅同一套（暗底、金色小标、衬线标题），不做成一张裸露的系统错误。
 */
export function ErrorPage() {
  const error = useRouteError()
  const { key } = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const status = isRouteErrorResponse(error) ? error.status : 500
  useDocumentTitle(status === 404 ? '页面未找到' : '页面加载失败')
  const isNotFound = status === 404

  useEffect(() => {
    heading.current?.focus()
  }, [key])

  return (
    <main id="main-content" className={styles.page}>
      <span className={styles.floor} aria-hidden="true" />

      <nav className={styles.nav} aria-label="主导航">
        <NavLink to="/" viewTransition>
          探索大厅
        </NavLink>
        <NavLink to="/ask" viewTransition>
          提问
        </NavLink>
      </nav>

      <section className={styles.panel} aria-labelledby="error-title">
        <p className={styles.code}>错误 {status}</p>
        <h1 id="error-title" ref={heading} tabIndex={-1} className={styles.title}>
          {isNotFound ? '页面未找到' : '页面加载失败'}
        </h1>
        <p className={styles.hint}>
          {isNotFound
            ? '这个地址下没有内容，回到大厅重新挑一张桌子吧。'
            : '页面块没取下来，通常是网络抖了一下。重新加载一般就好。'}
        </p>

        <div className={styles.actions}>
          {!isNotFound ? (
            <button type="button" className={styles.retry} onClick={() => window.location.reload()}>
              重新加载
            </button>
          ) : null}
          <NavLink className={styles.home} to="/" viewTransition>
            回到大厅
          </NavLink>
        </div>
      </section>

      <footer className={styles.footer} aria-hidden="true" />
    </main>
  )
}
