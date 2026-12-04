import { ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/Button/Button'
import { Input } from '@/components/ui/Input/Input'
import styles from './SearchEntry.module.css'

interface SearchEntryProps {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  /** 已有任务在进行中：禁掉重复提交。 */
  isBusy: boolean
}

/** 提问输入框能接受的最大长度，与后端 `query` 的 1～300 字符一致。 */
const MAX_QUERY_LENGTH = 300

/**
 * 首屏提问入口。
 *
 * 回车提交（原生 form 语义），按钮与回车走同一条 `onSubmit`。
 * 空白输入不发请求，也不显示错误——只把焦点留在输入框。
 */
export function SearchEntry({ value, onChange, onSubmit, isBusy }: SearchEntryProps) {
  const trimmed = value.trim()
  const disabled = isBusy || trimmed.length === 0

  return (
    <form
      className={styles.form}
      onSubmit={(event) => {
        event.preventDefault()
        if (disabled) return
        onSubmit()
      }}
    >
      <label className={styles.label} htmlFor="topic-query">
        <span>搜索议题</span>
        <kbd className={styles.kbd}>Enter ↵</kbd>
      </label>

      <div className={styles.shell}>
        <Input
          id="topic-query"
          name="query"
          className={styles.input}
          value={value}
          maxLength={MAX_QUERY_LENGTH}
          autoComplete="off"
          placeholder="例如：大学毕业后，应该考研还是工作？"
          onChange={(event) => onChange(event.target.value)}
        />
        <Button type="submit" className={styles.submit} disabled={disabled}>
          <span>{isBusy ? '分析中' : '探索'}</span>
          <ArrowUpRight aria-hidden="true" />
        </Button>
      </div>

      <p className={styles.hint}>
        输入问题后回车开始 · 最多 {MAX_QUERY_LENGTH} 字 · 也可以选下面的推荐议题
      </p>
    </form>
  )
}
