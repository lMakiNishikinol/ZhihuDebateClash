import { describe, expect, it } from 'vitest'
import { describeApiError } from './apiErrorMessages'
import { API_ERROR_CODES } from '@/constants/api'

describe('describeApiError', () => {
  it('为每个已知错误码返回非空文案', () => {
    for (const code of API_ERROR_CODES) {
      const descriptor = describeApiError(code)
      expect(descriptor.title.length).toBeGreaterThan(0)
      expect(descriptor.description.length).toBeGreaterThan(0)
    }
  })

  it('确定性错误不提供重试入口', () => {
    expect(describeApiError('INVALID_REQUEST').retryable).toBe(false)
    expect(describeApiError('NO_ZHIHU_RESULTS').retryable).toBe(false)
    expect(describeApiError('ANALYSIS_JOB_NOT_FOUND').retryable).toBe(false)
    expect(describeApiError('ZHIHU_OAUTH_NOT_CONFIGURED').retryable).toBe(false)
  })

  it('暂时性错误可以重试', () => {
    expect(describeApiError('ZHIHU_RATE_LIMITED').retryable).toBe(true)
    expect(describeApiError('ANALYSIS_JOB_QUEUE_FULL').retryable).toBe(true)
    expect(describeApiError('NETWORK_ERROR').retryable).toBe(true)
    expect(describeApiError('INTERNAL_ERROR').retryable).toBe(true)
  })

  it('未登录与未配置使用不同文案，避免误导', () => {
    expect(describeApiError('ZHIHU_NOT_LOGGED_IN').title).not.toBe(
      describeApiError('ZHIHU_NOT_CONFIGURED').title,
    )
    expect(describeApiError('ZHIHU_NOT_CONFIGURED').description).toContain('Access Secret')
  })

  it('空值与未知错误码回退到兜底文案，不抛异常', () => {
    const fallback = describeApiError('UNKNOWN_ERROR')

    expect(describeApiError(null)).toEqual(fallback)
    expect(describeApiError(undefined)).toEqual(fallback)
    expect(describeApiError('')).toEqual(fallback)
    expect(describeApiError('SOMETHING_NEW_FROM_BACKEND')).toEqual(fallback)
  })

  it('旧草案里的错误码不再被识别为已知码', () => {
    const fallback = describeApiError('UNKNOWN_ERROR')
    expect(describeApiError('PRESET_NOT_FOUND')).toEqual(fallback)
    expect(describeApiError('UPSTREAM_TIMEOUT')).toEqual(fallback)
  })

  it('响应无法解析时指出 JSON 与后端地址，不暴露内部细节', () => {
    const descriptor = describeApiError('MALFORMED_RESPONSE')

    expect(descriptor.description).toContain('JSON')
    expect(descriptor.description).toContain('VITE_API_BASE_URL')
    expect(descriptor.description).not.toContain('stack')
  })
})
