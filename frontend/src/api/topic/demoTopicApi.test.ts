import { describe, expect, it } from 'vitest'
import { ApiError } from '@/api/errors'
import { isDiscussion } from './validate'
import { createDemoTopicApi } from './demoTopicApi'

/** 演示适配器在测试中不需要人为延迟。 */
const api = createDemoTopicApi(0)

describe('演示数据适配器', () => {
  it('返回的议题列表带演示来源标注且结构合法', async () => {
    const response = await api.getPresets()

    expect(response.dataOrigin).toBe('preset')
    expect(response.items.length).toBeGreaterThan(0)

    for (const topic of response.items) {
      expect(topic.id).not.toBe('')
      expect(topic.url.startsWith('https://')).toBe(true)
      expect(['question', 'article']).toContain(topic.type)
    }
  })

  it('讨论响应通过结构校验：来源可解析、观点来源 ID 不悬空', async () => {
    const presets = await api.getPresets()
    const first = presets.items[0]
    expect(first).toBeDefined()
    if (!first) return

    const discussion = await api.createDiscussion({ presetId: first.id })

    expect(isDiscussion(discussion)).toBe(true)
    expect(discussion.dataOrigin).toBe('preset')
    expect(discussion.topic.id).toBe(first.id)

    const sourceIds = new Set(discussion.sources.map((source) => source.id))
    for (const perspective of discussion.perspectives) {
      for (const sourceId of perspective.sourceIds) {
        expect(sourceIds.has(sourceId)).toBe(true)
      }
    }
  })

  it('每个议题只返回自己用到的来源，不混入其它议题的来源', async () => {
    const presets = await api.getPresets()

    for (const topic of presets.items) {
      const discussion = await api.createDiscussion({ presetId: topic.id })
      const usedSourceIds = new Set(
        discussion.perspectives.flatMap((perspective) => perspective.sourceIds),
      )

      for (const source of discussion.sources) {
        expect(usedSourceIds.has(source.id)).toBe(true)
      }
    }
  })

  it('推断关系必须显式标为未核实，已核实关系必须有来源', async () => {
    const presets = await api.getPresets()

    for (const topic of presets.items) {
      const discussion = await api.createDiscussion({ presetId: topic.id })

      for (const edge of discussion.edges ?? []) {
        expect(['verified', 'inferred']).toContain(edge.verificationStatus)
        if (edge.verificationStatus === 'verified') {
          expect(edge.sourceIds.length).toBeGreaterThan(0)
        }
      }
    }
  })

  it('未知预制议题抛 PRESET_NOT_FOUND', async () => {
    await expect(api.createDiscussion({ presetId: 'not-exist' })).rejects.toMatchObject({
      code: 'PRESET_NOT_FOUND',
    })
  })

  it('缺少预制议题 ID 时抛 INVALID_INPUT', async () => {
    await expect(api.createDiscussion({})).rejects.toBeInstanceOf(ApiError)
    await expect(api.createDiscussion({})).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })

  it('空关键词搜索抛 INVALID_INPUT', async () => {
    await expect(api.searchTopics('   ')).rejects.toMatchObject({ code: 'INVALID_INPUT' })
  })
})
