import { describe, expect, it } from 'vitest'
import { describeApiError } from './apiErrorMessages'

describe('describeApiError', () => {
  it('为每个后端契约错误码返回可读文案', () => {
    const contractCodes = [
      'INVALID_INPUT',
      'PRESET_NOT_FOUND',
      'RATE_LIMITED',
      'UPSTREAM_UNAVAILABLE',
      'UPSTREAM_TIMEOUT',
      'INTERNAL_ERROR',
    ] as const

    for (const code of contractCodes) {
      const descriptor = describeApiError(code)
      expect(descriptor.title.length).toBeGreaterThan(0)
      expect(descriptor.description.length).toBeGreaterThan(0)
    }
  })

  it('确定性错误不提供重试入口', () => {
    expect(describeApiError('INVALID_INPUT').retryable).toBe(false)
    expect(describeApiError('PRESET_NOT_FOUND').retryable).toBe(false)
  })

  it('返回内容无法解析时不提供重试入口，避免用户反复重试', () => {
    const descriptor = describeApiError('INVALID_RESPONSE')

    expect(descriptor.retryable).toBe(false)
    expect(descriptor.description).toContain('JSON')
  })

  it('整体接口 404 与「预制议题不存在」使用不同文案', () => {
    const endpointMissing = describeApiError('ENDPOINT_NOT_FOUND')
    const presetMissing = describeApiError('PRESET_NOT_FOUND')

    expect(endpointMissing.title).not.toBe(presetMissing.title)
    expect(endpointMissing.retryable).toBe(false)
    expect(endpointMissing.description).toContain('404')
  })

  it('暂时性错误可以重试', () => {
    expect(describeApiError('RATE_LIMITED').retryable).toBe(true)
    expect(describeApiError('NETWORK_ERROR').retryable).toBe(true)
    expect(describeApiError('REQUEST_TIMEOUT').retryable).toBe(true)
  })

  it('空值与未知错误码回退到兜底文案，不抛异常', () => {
    const fallback = describeApiError('UNKNOWN_ERROR')

    expect(describeApiError(null)).toEqual(fallback)
    expect(describeApiError(undefined)).toEqual(fallback)
    expect(describeApiError('')).toEqual(fallback)
    expect(describeApiError('SOMETHING_NEW_FROM_BACKEND')).toEqual(fallback)
  })
})
