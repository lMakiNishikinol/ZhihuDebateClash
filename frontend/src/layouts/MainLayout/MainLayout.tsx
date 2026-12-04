import { NavLink, Outlet } from 'react-router'
import { APP_NAME, APP_SUBTITLE, PRIMARY_NAV_ITEMS } from '@/constants/app'
import styles from './MainLayout.module.css'

/**
 * 站点主布局。
 *
 * 结构照 PM 原型：左侧「交锋 + 暂定名」，右侧两个文字导航，下面是内容区。
 * 原型没有页脚与主题开关，这里保留一行页脚声明（完工检查要求页面有 footer，
 * 也让「AI 归纳、不代表知乎全部观点」这条始终可见）。
 */
export function MainLayout() {
  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        跳到主要内容
      </a>

      <header className={styles.header}>
        <div className={styles.brand}>
          <strong className={styles.brandName}>{APP_NAME}</strong>
          <span className={styles.brandNote}>{APP_SUBTITLE}</span>
        </div>

        <nav className={styles.nav} aria-label="主导航">
          {PRIMARY_NAV_ITEMS.map((item) =>
            item.to ? (
              <NavLink key={item.label} className={styles.navLink} to={item.to} end>
                {item.label}
              </NavLink>
            ) : (
              <span
                key={item.label}
                className={styles.navMuted}
                title={`${item.label}（${item.note}）`}
                aria-disabled="true"
              >
                {item.label}
              </span>
            ),
          )}
        </nav>
      </header>

      <main id="main-content" className={styles.main}>
        <Outlet />
      </main>

      <footer className={styles.footer}>
        立场、理由与论据由 AI
        从知乎回答摘要归纳，不是答主原话，也不代表知乎全部观点；每条结论请点开原文核对。
      </footer>
    </div>
  )
}
