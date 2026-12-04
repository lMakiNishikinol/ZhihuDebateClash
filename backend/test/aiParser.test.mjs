import test from 'node:test'
import assert from 'node:assert/strict'

import { parseAiAnalysis } from '../dist/services/aiParser.js'

const validAnalysis = {
  summary: '基于来源的总结。',
  viewpoints: [
    {
      id: 'v1',
      label: '大观点',
      summary: '大观点总结。',
      subViewpoints: [
        {
          id: 'sv1',
          label: '子观点',
          summary: '子观点总结。',
          arguments: [{ text: '论据', sourceIds: ['s1'] }],
          conditions: ['条件'],
          risks: ['风险'],
          sourceIds: ['s1'],
          confidence: 0.8,
        },
      ],
      sourceIds: ['s1'],
      confidence: 0.8,
    },
  ],
}

test('parses JSON embedded in explanatory text', () => {
  const result = parseAiAnalysis(`分析如下：\n\n${JSON.stringify(validAnalysis)}\n\n以上。`, ['s1'])
  assert.equal(result.viewpoints[0]?.subViewpoints[0]?.id, 'sv1')
})

test('rejects source references that are not in the evidence set', () => {
  assert.throws(
    () => parseAiAnalysis(JSON.stringify(validAnalysis), ['s2']),
    (error) => error instanceof Error && error.message === 'AI 引用了不存在的来源。',
  )
})
