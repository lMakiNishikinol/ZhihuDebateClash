import { NavLink } from 'react-router'
import styles from './AboutPage.module.css'

export function AboutPage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-6 py-12">
      <h1 className="text-2xl font-semibold">About</h1>
      <NavLink className={styles.pageLink} to="/home">
        Home
      </NavLink>
    </main>
  )
}
