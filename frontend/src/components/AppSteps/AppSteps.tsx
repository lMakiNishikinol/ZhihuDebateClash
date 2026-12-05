import styles from './AppSteps.module.css'

interface AppStepsProps {
  /** 1 提问 / 2 汇聚观点 / 3 深入理由 */
  current: 1 | 2 | 3
  className?: string
}

const STEPS = ['01 提问', '02 汇聚观点', '03 深入理由'] as const

/**
 * 探索进度条。三页共用一套：提问页停在 01，圆桌第 1 层是 02，进到某一层是 03。
 * 只表达「现在走到哪」，不做点击跳转——回退由面包屑负责。
 */
export function AppSteps({ current, className }: AppStepsProps) {
  return (
    <ol className={className ? `${styles.steps} ${className}` : styles.steps} aria-label="探索进度">
      {STEPS.map((label, index) => (
        <li
          key={label}
          data-current={current === index + 1 ? 'true' : undefined}
          aria-current={current === index + 1 ? 'step' : undefined}
        >
          {label}
        </li>
      ))}
    </ol>
  )
}
