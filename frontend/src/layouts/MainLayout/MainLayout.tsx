import { Outlet } from 'react-router'
import styles from './MainLayout.module.css'

/**
 * 站点外壳。
 *
 * 原型里大厅和房间各有自己的顶栏（大厅是「交锋 / 探索大厅 / 关于这个样例」，
 * 房间是「← 大厅 / 交锋 ROUND TABLE / 观点档案 · 讨论导航」），所以外壳只负责
 * 跳过导航、内容出口和归因声明，顶栏由各页面自己渲染。
 */
export function MainLayout() {
  return (
    <div className={styles.shell}>
      <a className={styles.skipLink} href="#main-content">
        跳到主要内容
      </a>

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
