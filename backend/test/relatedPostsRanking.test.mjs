import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { buildQueryProfile, scoreRelatedPost, selectDiverse } from '../dist/services/relatedPostsRanking.js'
import { metricsAt3, evaluateRelevance } from '../scripts/evaluate-related-posts.mjs'
import { compareRankings } from '../scripts/compare-related-posts.mjs'
const score = (query, title, excerpt = '', voteUpCount = 0) => scoreRelatedPost(buildQueryProfile(query), { title, excerpt, voteUpCount })

test('V2 preserves compound concepts, whole Latin words and language suffixes', () => {
  assert.deepEqual(buildQueryProfile('人工智能 产业').concepts.map(c => c.name), ['人工智能', '产业'])
  assert.equal(score('人工智能 产业', '人工栽培与智能温室产业'), undefined)
  assert.ok(score('考研', '硕士入学考试报名说明'))
  assert.equal(score('考研', '研究材料的思考'), undefined)
  assert.equal(score('AI', 'rain and email'), undefined)
  assert.ok(score('ＡＩ', 'AI development'))
  assert.equal(score('C++', 'C programming'), undefined)
  assert.ok(score('C++', 'C++ programming'))
})
test('V2 requires concept coverage, accepts cross-field support and does not let votes buy missing concepts', () => {
  assert.ok(score('模型 部署', '模型实践', '讨论部署方法'))
  assert.equal(score('模型 部署', '模型训练', '参数优化', 1e12), undefined)
  const a = score('模型 部署', '模型部署方法', '', 1)
  const b = score('模型 部署', '模型部署方法', '', 1e12)
  assert.equal(a.relevanceScore, b.relevanceScore)
  assert.ok(b.score - a.score <= 0.05)
})
test('V2 exclusions suppress false support and explicit contrast stops the negative scope', () => {
  for (const excerpt of ['不涉及芯片', '不讨论芯片', '与芯片无关']) {
    assert.equal(score('芯片', '芯片资料', excerpt), undefined)
  }
  assert.ok(score('芯片', '项目介绍', '不讨论软件，但支持芯片研发'))
})
test('V2.1 diversity cannot override interaction; only exact ties may prefer an absent type', () => {
  const rows = [
    { post: { type: 'answer' }, score: 116.04, relevanceScore: 116, index: 0 },
    { post: { type: 'answer' }, score: 116.03, relevanceScore: 116, index: 1 },
    { post: { type: 'article' }, score: 116.01, relevanceScore: 116, index: 2 },
    { post: { type: 'question' }, score: 104.05, relevanceScore: 104, index: 3 },
  ]
  assert.deepEqual(selectDiverse(rows, 3).map(c => c.index), [0, 1, 2])
  const ties = rows.slice(0, 3).map(c => ({ ...c, score: 116.04 }))
  assert.deepEqual(selectDiverse(ties, 3).map(c => c.index), [0, 2, 1])
})
test('NDCG uses graded gains, logarithmic discount and the full canonical ideal ordering', () => {
  const grades = new Map([['a', 3], ['b', 2], ['c', 0]])
  assert.equal(metricsAt3(['a', 'b'], ['a', 'b'], grades).ndcgAt3, 1)
  const expected = (3 + 7 / Math.log2(3)) / (7 + 3 / Math.log2(3))
  assert.ok(Math.abs(metricsAt3(['b', 'a'], ['a', 'b'], grades).ndcgAt3 - expected) < 1e-12)
  assert.equal(metricsAt3([], [], new Map()).ndcgAt3, null)
})
test('frozen original and held-out labels are immutable, V1 is reproduced, V2 clears the predeclared gate', async () => {
  const report = await compareRankings()
  assert.equal(report.eligibleForProduction, true)
  assert.ok(Object.values(report.gate).every(Boolean))
  for (const set of Object.values(report.datasets)) {
    assert.equal(set.v1.environment.datasetSha256, set.v2.environment.datasetSha256)
    assert.equal(set.v1.realZhihuCalls + set.v2.realZhihuCalls, 0)
    assert.ok(set.v1.cases.every(c => c.searchRequest.params.Count === '10'))
  }
  const current = await evaluateRelevance({ algorithm: 'production', repeats: 1 })
  assert.deepEqual(current.cases.map(c => c.ranking), report.datasets.original.v2.cases.map(c => c.ranking))
  const bytes = await readFile(new URL('./fixtures/related-posts-relevance.synthetic.json', import.meta.url))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), '048b58c02fde141cfb027ceadc3ffe7a17fd29e41e0366f7ea1c337f69da8390')
})
