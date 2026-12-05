import { describe, expect, it } from 'vitest'
import { mockAnalysis } from '@/testing/fixtures/roundtableFixtures'
import { sourceRefOf, toProgressView, toRoundtableView } from './roundtableViewModel'

describe('toRoundtableView', () => {
  it('按顺序稳定分配观点配色，超过四个循环', () => {
    const view = toRoundtableView(mockAnalysis)

    expect(view.viewpoints.map((item) => item.tone)).toEqual(['primary', 'secondary', 'tertiary'])

    const doubled = toRoundtableView({
      ...mockAnalysis,
      viewpoints: [...mockAnalysis.viewpoints, ...mockAnalysis.viewpoints],
    })
    expect(doubled.viewpoints.map((item) => item.tone)).toEqual([
      'primary',
      'secondary',
      'tertiary',
      'quaternary',
      'primary',
      'secondary',
    ])
  })

  it('解析不到的引用进入 missingSourceIds，不抛错也不给假链接', () => {
    const view = toRoundtableView(mockAnalysis)
    const secondArgument = view.viewpoints[1]?.subViewpoints[0]?.arguments[1]

    expect(secondArgument?.sources).toEqual([])
    expect(secondArgument?.missingSourceIds).toEqual(['s9'])
  })

  it('统计每个观点可解析来源的去重条数', () => {
    const view = toRoundtableView(mockAnalysis)

    expect(view.viewpoints.map((item) => item.sourceCount)).toEqual([1, 1, 1])
  })

  it('标注来源少于预算，供页面解释「为什么只有 N 条」', () => {
    const view = toRoundtableView(mockAnalysis)

    expect(view.retrieval.collectedSources).toBe(3)
    expect(view.retrieval.requestedBudget).toBe(30)
    expect(view.retrieval.isShortOfBudget).toBe(true)
  })

  it('保留 warnings，归因声明不能丢', () => {
    const view = toRoundtableView(mockAnalysis)

    expect(view.warnings.length).toBeGreaterThan(0)
  })

  it('来源域名去掉 www. 前缀，坏链接退化为固定文案', () => {
    expect(
      sourceRefOf({ ...mockAnalysis.sources[0]!, url: 'https://www.zhihu.com/question/1' }).host,
    ).toBe('zhihu.com')
    expect(sourceRefOf({ ...mockAnalysis.sources[0]!, url: 'not-a-url' }).host).toBe('链接不可用')
  })
})

describe('toProgressView', () => {
  it('没有进度时返回 undefined', () => {
    expect(toProgressView(undefined)).toBeUndefined()
  })

  it('比例落在 0–1 之间，目标为 0 时不除零', () => {
    expect(
      toProgressView({ stage: 'collecting_answers', collectedSources: 15, targetSources: 30 })
        ?.ratio,
    ).toBe(0.5)
    expect(
      toProgressView({ stage: 'collecting_answers', collectedSources: 40, targetSources: 30 })
        ?.ratio,
    ).toBe(1)
    expect(
      toProgressView({ stage: 'collecting_answers', collectedSources: 0, targetSources: 0 })?.ratio,
    ).toBe(0)
  })

  it('只有收集阶段的条数才有意义', () => {
    expect(
      toProgressView({ stage: 'searching', collectedSources: 1, targetSources: 30 })?.isCollecting,
    ).toBe(true)
    expect(
      toProgressView({ stage: 'analyzing', collectedSources: 30, targetSources: 30 })?.isCollecting,
    ).toBe(false)
  })
})
