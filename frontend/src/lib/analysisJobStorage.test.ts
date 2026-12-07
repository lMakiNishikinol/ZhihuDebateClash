import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAnalysisJob, readAnalysisJob, saveAnalysisJob } from './analysisJobStorage'

/** 与模块内部使用的键保持一致 */
const KEY = 'roundtable:analysis-job'

beforeEach(() => {
  window.sessionStorage.clear()
  clearAnalysisJob()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('分析任务跨页记录', () => {
  it('写入后能读回，清除后读不到', () => {
    saveAnalysisJob({ jobId: 'job_1', query: '问题一' })

    expect(window.sessionStorage.getItem(KEY)).toBe(
      JSON.stringify({ jobId: 'job_1', query: '问题一' }),
    )
    expect(readAnalysisJob()).toEqual({ jobId: 'job_1', query: '问题一' })

    clearAnalysisJob()
    expect(readAnalysisJob()).toBeNull()
  })

  it('记录损坏时当作没有记录，不抛错', () => {
    window.sessionStorage.setItem(KEY, '{不是 JSON')

    expect(readAnalysisJob()).toBeNull()
  })

  it('sessionStorage 被拒（隐私模式）时退化成内存记录，不抛错', () => {
    const denied = () => {
      throw new Error('storage denied')
    }
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(denied)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(denied)

    expect(() => saveAnalysisJob({ jobId: 'job_mem', query: '内存里的问题' })).not.toThrow()
    expect(readAnalysisJob()).toEqual({ jobId: 'job_mem', query: '内存里的问题' })
  })
})
