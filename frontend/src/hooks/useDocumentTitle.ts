import { APP_NAME } from '@/constants/app'
import { useEffect } from 'react'

/**
 * 给当前页面挂一个标题。浏览器标签页、书签、分享卡片都靠它，
 * 也顺手让返回历史里的条目能认出来。
 */
export function useDocumentTitle(title?: string) {
  useEffect(() => {
    const previous = document.title
    document.title = title ? `${title} · ${APP_NAME}` : `${APP_NAME} · 圆桌`
    return () => {
      document.title = previous
    }
  }, [title])
}
