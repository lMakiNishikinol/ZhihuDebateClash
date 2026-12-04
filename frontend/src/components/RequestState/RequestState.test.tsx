import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RequestState } from './RequestState'

afterEach(() => {
  cleanup()
})

describe('RequestState', () => {
  it('加载中渲染加载提示，不渲染内容', () => {
    render(
      <RequestState status="loading">
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByRole('status')).toBeDefined()
    expect(screen.getByText('正在加载…')).toBeDefined()
    expect(screen.queryByText('讨论内容')).toBeNull()
  })

  it('可重试错误显示文案与重试按钮，点击回调生效', () => {
    const onRetry = vi.fn()

    render(
      <RequestState status="error" errorCode="ZHIHU_RATE_LIMITED" onRetry={onRetry}>
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByRole('alert')).toBeDefined()
    expect(screen.getByText('请求过于频繁')).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: /重试/ }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('不可重试错误不提供重试按钮', () => {
    render(
      <RequestState status="error" errorCode="INVALID_REQUEST" onRetry={vi.fn()}>
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByText('输入有误')).toBeDefined()
    expect(screen.queryByRole('button', { name: /重试/ })).toBeNull()
  })

  it('分析任务失败类错误不提供重试按钮', () => {
    render(
      <RequestState status="error" errorCode="ANALYSIS_JOB_INTERRUPTED" onRetry={vi.fn()}>
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByText('任务被中断')).toBeDefined()
    expect(screen.queryByRole('button', { name: /重试/ })).toBeNull()
  })

  it('无错误码时使用兜底文案而不是空白', () => {
    render(
      <RequestState status="error" errorCode={null}>
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByText('出现未知错误')).toBeDefined()
  })

  it('请求成功但没有内容时渲染空态', () => {
    render(
      <RequestState
        status="ready"
        isEmpty
        emptyTitle="没有观点"
        emptyDescription="换一个议题试试。"
      >
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByText('没有观点')).toBeDefined()
    expect(screen.getByText('换一个议题试试。')).toBeDefined()
    expect(screen.queryByText('讨论内容')).toBeNull()
  })

  it('请求成功且有内容时渲染子节点', () => {
    render(
      <RequestState status="ready">
        <p>讨论内容</p>
      </RequestState>,
    )

    expect(screen.getByText('讨论内容')).toBeDefined()
  })
})
