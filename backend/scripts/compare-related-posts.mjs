import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import { evaluateRelevance, datasetPath } from './evaluate-related-posts.mjs'
const root = fileURLToPath(new URL('../../', import.meta.url))
const outputDirectory = path.join(root, 'docs/acceptance/issue4-related-posts-ranking-v2')
const hash = async p => createHash('sha256').update(await readFile(p)).digest('hex')
export async function compareRankings() {
  const freeze = JSON.parse(await readFile(path.join(outputDirectory, 'freeze.json'), 'utf8'))
  const heldout = path.join(root, 'backend/test/fixtures/related-posts-relevance-heldout.synthetic.json')
  const oldBaseline = path.join(root, 'docs/acceptance/issue4-related-posts-relevance/baseline.json')
  async function assertFrozen() {
    assert.equal(await hash(datasetPath), freeze.originalDatasetSha256)
    assert.equal(await hash(heldout), freeze.heldoutDatasetSha256)
    assert.equal(await hash(oldBaseline), freeze.originalBaselineSha256)
  }
  await assertFrozen()
  const datasets = {}
  for (const [name, file] of [['original', datasetPath], ['heldout', heldout]]) {
    const v1 = await evaluateRelevance({ datasetFile: file, algorithm: 'v1' })
    const v2 = await evaluateRelevance({ datasetFile: file, algorithm: 'v2' })
    const cases = v1.cases.map((a, i) => {
      const b = v2.cases[i]
      assert.equal(a.id, b.id)
      const falseIds = c => new Set(c.ranking.filter(item => !item.relevant).map(item => item.id))
      const missed = c => new Set(c.falseNegatives.map(item => item.id))
      return { id: a.id, query: a.query, v1: a, v2: b,
        newFalsePositives: [...falseIds(b)].filter(id => !falseIds(a).has(id)),
        removedFalsePositives: [...falseIds(a)].filter(id => !falseIds(b).has(id)),
        newFalseNegatives: [...missed(b)].filter(id => !missed(a).has(id)),
        recovered: [...missed(a)].filter(id => !missed(b).has(id)),
        changed: JSON.stringify(a.ranking.map(i => i.id)) !== JSON.stringify(b.ranking.map(i => i.id)) }
    })
    datasets[name] = { v1, v2, cases }
  }
  const historical = JSON.parse(await readFile(oldBaseline, 'utf8'))
  for (let i = 0; i < historical.cases.length; i++) {
    const a = historical.cases[i], b = datasets.original.v1.cases[i]
    assert.deepEqual(a.ranking, b.ranking, 'V1 ranking must reproduce frozen historical results')
    for (const key of Object.keys(a.metrics)) assert.equal(a.metrics[key], b.metrics[key])
  }
  await assertFrozen()
  const a = datasets.heldout.v1.summary, b = datasets.heldout.v2.summary
  // Fixed BEFORE examining held-out results. Do not weaken this gate based on outcomes.
  const gate = { heldoutPrecisionImproves: b.precisionAt3 > a.precisionAt3,
    heldoutRecallNoDrop: b.recallAt3 >= a.recallAt3,
    heldoutNdcgImproves: b.ndcgAt3 > a.ndcgAt3,
    heldoutMrrNoDrop: b.mrr >= a.mrr,
    heldoutCoverageNoDrop: b.relevantResultCoverage >= a.relevantResultCoverage,
    originalPrecisionNoSevereDrop: datasets.original.v2.summary.precisionAt3 >= datasets.original.v1.summary.precisionAt3 - 0.05,
    originalRecallNoSevereDrop: datasets.original.v2.summary.recallAt3 >= datasets.original.v1.summary.recallAt3 - 0.05,
    criticalOriginalCasesPass: ['exact-title', 'unrelated-high-votes', 'english-boundaries', 'canonical-duplicates'].every(id => datasets.original.v2.cases.find(c => c.id === id).metrics.precisionAt3 === 1) && datasets.original.v2.cases.find(c => c.id === 'no-relevant-results').ranking.length === 0 }
  return { provenance: 'OFFLINE SYNTHETIC comparison; NOT real Zhihu accuracy', freeze,
    methodology: { relevant: 'grade>=2', ndcg: '(2^grade-1)/log2(rank+1); ideal top3 of full unique labelled fixture universe', aggregate: 'macro over answerable cases, same as previous metrics', candidateCount: 10, realZhihuCalls: 0, realAiCalls: 0 },
    datasets, gate, eligibleForProduction: Object.values(gate).every(Boolean) }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const result = await compareRankings()
  const followupDirectory = path.join(root, 'docs/acceptance/issue4-related-posts-live/v2-live')
  await mkdir(followupDirectory, { recursive: true })
  await writeFile(path.join(followupDirectory, 'followup-metrics.json'), JSON.stringify(result, null, 2) + '\n')
  console.log(JSON.stringify({ summaries: Object.fromEntries(Object.entries(result.datasets).map(([name, d]) => [name, { v1: d.v1.summary, v2: d.v2.summary }])), gate: result.gate, eligibleForProduction: result.eligibleForProduction }, null, 2))
}
