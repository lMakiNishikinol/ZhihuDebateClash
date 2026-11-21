import { useEffect, useRef } from 'react'
import { isRouteErrorResponse, NavLink, useLocation, useRouteError } from 'react-router'
import styles from './ErrorPage.module.css'

export function ErrorPage() {
  const error = useRouteError()
  const { key } = useLocation()
  const heading = useRef<HTMLHeadingElement>(null)
  const status = isRouteErrorResponse(error) ? error.status : 500
  const isNotFound = status === 404

  useEffect(() => {
    heading.current?.focus()
  }, [key])

  return (
    <main className="grid min-h-dvh place-items-center px-6 py-12">
      <section aria-labelledby="error-title" className="w-full max-w-md space-y-4">
        <p className={styles.statusCode}>错误 {status}</p>
        <h1 id="error-title" ref={heading} tabIndex={-1} className="text-3xl font-semibold">
          {isNotFound ? '页面未找到' : '页面加载失败'}
        </h1>
        <p className={styles.description}>
          {isNotFound ? '请检查网址是否正确，或返回首页。' : '请稍后再试，或返回首页继续浏览。'}
        </p>
        <NavLink className={styles.homeLink} to="/home">
          返回首页
        </NavLink>
      </section>
    </main>
  )
}
