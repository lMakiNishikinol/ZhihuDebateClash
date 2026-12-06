import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { metricsAt3, summarize, evaluateRelevance, datasetPath } from '../scripts/evaluate-related-posts.mjs'

test('metric denominators, rank positions and no-answer cases are explicit', () => {
  const m = metricsAt3(['negative', 'p1', 'p2'], ['p1', 'p2', 'p3', 'p4'])
  assert.equal(m.precisionAt3, 2 / 3)
  assert.equal(m.recallAt3, 0.5)
  assert.equal(m.reciprocalRank, 0.5)
  assert.equal(metricsAt3(['p'], ['p']).precisionAt3, 1 / 3)
  assert.equal(metricsAt3(['p'], ['p']).returnedPrecision, 1)
  assert.equal(metricsAt3([], ['p']).reciprocalRank, 0)
  assert.equal(metricsAt3([], []).recallAt3, null)
  assert.equal(metricsAt3([], []).reciprocalRank, null)
  assert.throws(() => metricsAt3(['p', 'p'], ['p']))
  const summary = summarize([{ metrics: metricsAt3(['p'], ['p']) }, { metrics: metricsAt3([], []) }])
  assert.equal(summary.precisionAt3, 1 / 3)
  assert.equal(summary.relevantResultCoverage, 1)
  assert.equal(summary.nonemptyValidResultCoverage, 0.5)
  assert.equal(summary.noAnswerCorrectEmpty, 1)
})

test('all synthetic cases have intent, labels and consistent canonical entity judgements', async () => {
  const data = JSON.parse(await readFile(datasetPath, 'utf8'))
  assert.ok(data.cases.length >= 12)
  assert.equal(new Set(data.cases.map(c => c.id)).size, data.cases.length)
  for (const c of data.cases) {
    assert.equal(c.provenance, 'synthetic fixture')
    assert.ok(c.query && c.intent)
    const labels = new Map()
    for (const row of c.candidates) {
      assert.equal(row.provenance, 'synthetic fixture')
      assert.ok(row.rationale && Number.isInteger(row.grade) && row.grade >= 0 && row.grade <= 3)
      assert.match(row.post.Title, /synthetic fixture/)
      if (labels.has(row.expectedId)) assert.equal(labels.get(row.expectedId), row.grade)
      labels.set(row.expectedId, row.grade)
    }
  }
})

test('unchanged production ranking has a reproducible LOCAL HTTP quality baseline and known limitations', async () => {
  const result = await evaluateRelevance()
  assert.equal(result.repeatCount, 2)
  assert.equal(result.reproducible, true)
  assert.equal(result.realZhihuCalls, 0)
  assert.equal(result.realAiCalls, 0)
  assert.equal(result.localSearchCalls, 39)
  const byId = Object.fromEntries(result.cases.map(c => [c.id, c]))
  assert.equal(byId['exact-title'].metrics.precisionAt3, 1)
  assert.equal(byId['unrelated-high-votes'].ranking.some(i => !i.relevant), false)
  assert.equal(byId['english-boundaries'].metrics.precisionAt3, 1)
  assert.equal(byId['no-relevant-results'].ranking.length, 0)
  assert.equal(byId['canonical-duplicates'].ranking.length, 3)
  assert.equal(byId['canonical-duplicates'].metrics.relevantTotal, 3)
  // Characterize limitations rather than claiming these known wrong rankings are quality successes.
  assert.equal(byId['similar-different-topic'].ranking[0].relevant, false)
  assert.equal(byId['excerpt-only'].ranking[0].relevant, false)
  assert.equal(byId['acronym-ambiguity'].ranking[0].relevant, false)
  assert.equal(byId['synonym-only'].ranking.some(i => !i.relevant), true)
  assert.equal(byId['synonym-only'].falseNegatives.length, 1)
  assert.equal(byId['outside-top-ten'].metrics.recallAt3, 0)
  assert.equal(byId['outside-top-ten'].oracleRecallAt3FullFixture, 1)
  assert.equal(byId['outside-top-ten'].oracleRecallAt3TopTen, 0)
  assert.ok(result.poolSensitivity.every(c => c.result.metrics.recallAt3 === 0))
  assert.equal(result.relevantInsideWindowControl.metrics.recallAt3, 1)
  assert.equal(byId['stronger-outside-top-ten'].ranking[0].grade, 2)
  assert.equal(byId['stronger-outside-top-ten'].oracleRecallAt3TopTen, 0.5)
  assert.equal(byId['stronger-outside-top-ten'].oracleRecallAt3FullFixture, 1)
  assert.equal(new Set(byId['type-diversity'].ranking.map(i => i.type)).size, 1)
})
