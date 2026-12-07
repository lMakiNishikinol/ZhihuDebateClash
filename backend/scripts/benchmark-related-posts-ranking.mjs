import { readFile, writeFile } from 'node:fs/promises'
import { performance } from 'node:perf_hooks'
import { buildQueryProfile, scoreRelatedPost } from '../dist/services/relatedPostsRanking.js'
const files = ['related-posts-relevance.synthetic.json', 'related-posts-relevance-heldout.synthetic.json']
const cases = []
for (const file of files) cases.push(...JSON.parse(await readFile(new URL('../test/fixtures/' + file, import.meta.url), 'utf8')).cases)
const passes = 50
function pass() {
  let candidates = 0
  for (const c of cases) {
    const profile = buildQueryProfile(c.query)
    for (const item of c.candidates.slice(0, 10)) {
      scoreRelatedPost(profile, { title: item.post.Title, excerpt: item.post.ContentText, voteUpCount: item.post.VoteUpCount })
      candidates++
    }
  }
  return candidates
}
for (let i = 0; i < 5; i++) pass()
const start = performance.now()
let candidates = 0
for (let i = 0; i < passes; i++) candidates += pass()
const elapsedMs = performance.now() - start
const result = { provenance: 'local synthetic CPU-only microbenchmark; not real API latency', node: process.version,
  warmupPasses: 5, measuredPasses: passes, queryProfiles: cases.length * passes, candidates,
  elapsedMs, msPerQueryProfileAndPool: elapsedMs / (cases.length * passes), msPerCandidate: elapsedMs / candidates,
  includes: 'query profile and V2 candidate scoring', excludes: 'HTTP, URL validation, deduplication, diversity, DTO, AI', realZhihuCalls: 0 }
await writeFile(new URL('../../docs/acceptance/issue4-related-posts-ranking-v2/cost.json', import.meta.url), JSON.stringify(result, null, 2) + '\n')
console.log(JSON.stringify(result, null, 2))
