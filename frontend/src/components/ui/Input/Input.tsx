import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import styles from './Input.module.css'

function Input({ className, type, ...props }: ComponentProps<'input'>) {
  return <input type={type} data-slot="input" className={cn(styles.root, className)} {...props} />
}

export { Input }
