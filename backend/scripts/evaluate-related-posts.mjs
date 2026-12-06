import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const backend = fileURLToPath(new URL('../', import.meta.url))
export const datasetPath = path.join(backend, 'test/fixtures/related-posts-relevance.synthetic.json')
export function metricsAt3(ranking, relevantIds, grades = new Map(relevantIds.map(id => [id, 1]))) {
  assert.equal(new Set(ranking).size, ranking.length, 'Ranking must contain unique canonical IDs')
  const relevant = new Set(relevantIds), first = ranking.slice(0, 3)
  const hits = first.filter(id => relevant.has(id)).length
  const index = first.findIndex(id => relevant.has(id))
  const dcg = values => values.slice(0, 3).reduce((sum, grade, i) => sum + (2 ** grade - 1) / Math.log2(i + 2), 0)
  const ideal = dcg([...grades.values()].sort((a, b) => b - a))
  return { ndcgAt3: ideal ? dcg(first.map(id => grades.get(id) ?? 0)) / ideal : null, hits, returned: first.length, relevantTotal: relevant.size, precisionAt3: hits / 3,
    returnedPrecision: first.length ? hits / first.length : null,
    recallAt3: relevant.size ? hits / relevant.size : null,
    reciprocalRank: relevant.size ? (index < 0 ? 0 : 1 / (index + 1)) : null }
}
export function summarize(rows) {
  assert.ok(rows.length > 0, 'At least one labelled case is required')
  const answerable = rows.filter(row => row.metrics.relevantTotal > 0)
  const average = key => answerable.length ? answerable.reduce((s, r) => s + r.metrics[key], 0) / answerable.length : null
  const hits = rows.reduce((s, row) => s + row.metrics.hits, 0)
  const returned = rows.reduce((s, row) => s + row.metrics.returned, 0)
  return { caseCount: rows.length, answerableCases: answerable.length,
    ndcgAt3: average('ndcgAt3'), precisionAt3: average('precisionAt3'), recallAt3: average('recallAt3'), mrr: average('reciprocalRank'),
    relevantResultCoverage: answerable.length ? answerable.filter(r => r.metrics.hits > 0).length / answerable.length : null,
    nonemptyValidResultCoverage: rows.filter(r => r.metrics.returned > 0).length / rows.length,
    microReturnedPrecision: returned ? hits / returned : null,
    allCasePrecisionAt3: hits / (3 * rows.length), hits, returned,
    noAnswerCases: rows.length - answerable.length,
    noAnswerCorrectEmpty: rows.filter(r => !r.metrics.relevantTotal && !r.metrics.returned).length }
}
export async function evaluateRelevance({ repeats = 2, datasetFile = datasetPath, algorithm = 'v1' } = {}) {
  assert.ok(Number.isInteger(repeats) && repeats >= 1)
  const dataset = JSON.parse(await readFile(datasetFile, 'utf8'))
  assert.match(dataset.provenance, /synthetic fixture/)
  let active, candidateRows = [], calls = []
  const fixture = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1'), params = Object.fromEntries(url.searchParams)
    calls.push({ method: request.method, path: url.pathname, params }) // Never capture headers or authentication values.
    response.setHeader('Content-Type', 'application/json')
    if (request.method !== 'GET' || url.pathname !== '/api/v1/content/zhihu_search' || params.Query !== active.query || params.Count !== '10') {
      response.statusCode = 500; response.end(JSON.stringify({ Code: 1 })); return
    }
    response.end(JSON.stringify({ Code: 0, Data: { Items: candidateRows.slice(0, Number(params.Count)).map(row => row.post) } }))
  })
  await new Promise(resolve => fixture.listen(0, '127.0.0.1', resolve))
  // Disable dotenv/config's default lookup: this path is nonexistent and is not an environment file.
  process.env.DOTENV_CONFIG_PATH = path.join(backend, 'test/fixtures/NO_ENV_FILE')
  process.env.DOTENV_CONFIG_QUIET = 'true'
  process.env.MOCK_MODE = 'false' // Actual ranking code with LOCAL HTTP data, not built-in Mock data.
  process.env.ZHIHU_API_BASE = `http://127.0.0.1:${fixture.address().port}`
  process.env.ZHIHU_ACCESS_SECRET = 'synthetic-fixture-only-not-a-credential'
  process.env.NO_PROXY = '127.0.0.1,localhost'
  try {
    const { env } = await import('../dist/config/env.js')
    env.ZHIHU_API_BASE = process.env.ZHIHU_API_BASE
    env.ZHIHU_ACCESS_SECRET = process.env.ZHIHU_ACCESS_SECRET
    env.MOCK_MODE = false
    const { getRelatedPosts } = await import(`../dist/services/relatedPostsService.js?evaluation=${fixture.address().port}`)
    async function run(testCase, rows = testCase.candidates) {
      active = testCase; candidateRows = rows
      const startCalls = calls.length, labels = new Map()
      for (const row of testCase.candidates) {
        assert.equal(row.provenance, 'synthetic fixture')
        assert.ok([0, 1, 2, 3].includes(row.grade) && row.rationale)
        if (labels.has(row.expectedId)) assert.equal(labels.get(row.expectedId).grade, row.grade)
        labels.set(row.expectedId, row)
      }
      const result = await getRelatedPosts(testCase.query, 3, algorithm === 'production' ? undefined : algorithm)
      assert.equal(calls.length - startCalls, 1, 'One LOCAL search call per evaluation')
      assert.ok(result.items.length <= 3)
      assert.equal(new Set(result.items.map(i => i.url)).size, result.items.length)
      const ranking = result.items.map(item => {
        const label = labels.get(item.id)
        assert.ok(label, 'Every returned ID must have a pre-existing label')
        return { ...item, grade: label.grade, relevant: label.grade >= 2, annotation: label.rationale }
      })
      const positives = [...labels].filter(([, v]) => v.grade >= 2).map(([id]) => id)
      const windowPositiveIds = [...new Set(rows.slice(0, 10).filter(r => r.grade >= 2).map(r => r.expectedId))]
      return { id: testCase.id, query: testCase.query, intent: testCase.intent,
        fixtureRows: rows.length, observedRows: Math.min(rows.length, 10), uniqueLabelledEntities: labels.size,
        searchRequest: calls.at(-1), ranking,
        metrics: metricsAt3(ranking.map(i => i.id), positives, new Map([...labels].map(([id, row]) => [id, row.grade]))),
        windowRecallAt3: windowPositiveIds.length ? ranking.filter(i => i.relevant).length / windowPositiveIds.length : null,
        falseNegatives: positives.filter(id => !ranking.some(item => item.id === id)).map(id => ({ id, annotation: labels.get(id).rationale, presentInTopTen: rows.slice(0, 10).some(r => r.expectedId === id) })),
        oracleRecallAt3FullFixture: positives.length ? Math.min(3, positives.length) / positives.length : null,
        oracleRecallAt3TopTen: positives.length ? Math.min(3, windowPositiveIds.length) / positives.length : null }
    }
    const runs = []
    for (let iteration = 0; iteration < repeats; iteration++) {
      const rows = []
      for (const testCase of dataset.cases) rows.push(await run(testCase))
      runs.push(rows)
    }
    for (const other of runs.slice(1)) assert.deepEqual(other, runs[0], 'Repeated rankings/metrics must be identical')
    const boundary = dataset.cases.find(c => c.id === 'outside-top-ten'), poolSensitivity = []
    for (const size of boundary ? [3, 5, 10, 12] : []) poolSensitivity.push({ suppliedPrefixRows: size, result: await run(boundary, boundary.candidates.slice(0, size)) })
    const control = boundary ? await run(boundary, [...boundary.candidates.slice(10), ...boundary.candidates.slice(0, 8)]) : null
    const algorithmHash = createHash('sha256').update(await readFile(path.join(backend, 'src/services/relatedPostsService.ts'))).digest('hex')
    return { provenance: 'OFFLINE SYNTHETIC FIXTURE EVALUATION; not real Zhihu accuracy', annotationPolicy: dataset.annotationPolicy,
      methodology: { cutoff: 3, positiveThreshold: 2, summaryDenominator: 'answerable cases only; full unique labelled fixture universe for recall', noAnswerMetrics: 'recall and RR null; empty correctness reported separately', precisionDenominator: 'always 3; additionally report precision over actual returned items', candidateLimit: 10, builtInMockUsed: false, historicalRealEvidenceIncluded: false },
      algorithm, environment: { node: process.version, icu: process.versions.icu, algorithmSha256: algorithmHash, datasetSha256: createHash('sha256').update(await readFile(datasetFile)).digest('hex') },
      summary: summarize(runs[0]), cases: runs[0], repeatCount: repeats, reproducible: true,
      poolSensitivity, relevantInsideWindowControl: control, localSearchCalls: calls.length, realZhihuCalls: 0, realAiCalls: 0 }
  } finally {
    fixture.closeAllConnections()
    await new Promise(resolve => fixture.close(resolve))
  }
}
if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const report = await evaluateRelevance(), outputIndex = process.argv.indexOf('--output')
  if (outputIndex >= 0) {
    assert.ok(process.argv[outputIndex + 1], '--output requires a path')
    const output = path.resolve(process.argv[outputIndex + 1])
    assert.notEqual(output, path.resolve(backend, '../docs/acceptance/issue4-related-posts-relevance/baseline.json'), 'Historical baseline is immutable')
    assert.notEqual(output, datasetPath, 'Frozen dataset is immutable')
    await mkdir(path.dirname(output), { recursive: true })
    await writeFile(output, JSON.stringify(report, null, 2) + '\n')
  }
  console.log(JSON.stringify({ provenance: report.provenance, summary: report.summary, localSearchCalls: report.localSearchCalls, reproducible: report.reproducible }, null, 2))
}
