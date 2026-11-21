import { NavLink } from 'react-router'
import styles from './HomePage.module.css'

export function HomePage() {
  return (
    <main className="mx-auto max-w-xl space-y-4 px-6 py-12">
      <h1 className="text-2xl font-semibold">Home</h1>
      <NavLink className={styles.pageLink} to="/about">
        About
      </NavLink>
    </main>
  )
}
