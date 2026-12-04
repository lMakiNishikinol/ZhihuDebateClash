import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { toErrorCopy, toPageState } from './topicPageState'

describe('toPageState', () => {
  it('idle 落进入场态，提交后落加载态', () => {
    expect(
      toPageState({ status: 'idle', hasResult: false, isLoadingRecommendations: false }).mode,
    ).toBe('entry')
    expect(
      toPageState({ status: 'queued', hasResult: false, isLoadingRecommendations: false }).mode,
    ).toBe('loading')
    expect(
      toPageState({ status: 'running', hasResult: false, isLoadingRecommendations: false }).mode,
    ).toBe('loading')
  })

  it('成功且有结果才是结果态，失败一律错误态', () => {
    expect(
      toPageState({ status: 'succeeded', hasResult: true, isLoadingRecommendations: false }).mode,
    ).toBe('overview')
    // 状态说成功但没有 result：不能当成结果页渲染
    expect(
      toPageState({ status: 'succeeded', hasResult: false, isLoadingRecommendations: false }).mode,
    ).toBe('entry')
    expect(
      toPageState({ status: 'failed', hasResult: false, isLoadingRecommendations: false }).mode,
    ).toBe('error')
  })

  it('运行中禁用重复提交，推荐加载与主流程互不影响', () => {
    const busy = toPageState({
      status: 'running',
      hasResult: false,
      isLoadingRecommendations: true,
    })
    expect(busy.isBusy).toBe(true)
    expect(busy.isRecommendationsLoading).toBe(true)

    const idle = toPageState({ status: 'idle', hasResult: false, isLoadingRecommendations: false })
    expect(idle.isBusy).toBe(false)
  })

  it('可重试与需登录来自 ApiError 的分类', () => {
    const network = new ApiError('NETWORK_ERROR', '无法连接服务器')
    expect(
      toPageState({
        status: 'failed',
        hasResult: false,
        error: network,
        isLoadingRecommendations: false,
      }).canRetry,
    ).toBe(true)

    const expired = new ApiError('ZHIHU_SESSION_EXPIRED', '登录已过期')
    expect(
      toPageState({
        status: 'failed',
        hasResult: false,
        error: expired,
        isLoadingRecommendations: false,
      }).requiresLogin,
    ).toBe(true)
  })
})

describe('toErrorCopy', () => {
  it('没有错误时给出可展示的兜底文案', () => {
    const copy = toErrorCopy(undefined)
    expect(copy.title.length).toBeGreaterThan(0)
    expect(copy.action).toBe('none')
  })

  it('高频错误码给出下一步动作', () => {
    expect(toErrorCopy(new ApiError('NO_ZHIHU_RESULTS', '没搜到')).action).toBe('retry')
    expect(toErrorCopy(new ApiError('ZHIHU_RATE_LIMITED', '限流')).action).toBe('wait')
    expect(toErrorCopy(new ApiError('ZHIHU_NOT_CONFIGURED', '未配置')).action).toBe('none')
    expect(toErrorCopy(new ApiError('ZHIHU_SESSION_EXPIRED', '过期')).action).toBe('login')
  })

  it('未收录的错误码按可重试与否给出建议，不渲染 details', () => {
    const retryable = toErrorCopy(new ApiError('INTERNAL_ERROR', '内部错误', { details: 'stack' }))
    expect(retryable.action).toBe('retry')
    expect(JSON.stringify(retryable)).not.toContain('stack')

    const fatal = toErrorCopy(new ApiError('INVALID_REQUEST', '参数不对'))
    expect(fatal.action).toBe('none')
  })
})
