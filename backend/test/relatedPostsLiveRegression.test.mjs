import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { replayRecorded } from '../scripts/replay-recorded-related-posts.mjs'
import { buildQueryProfile, scoreRelatedPost, selectDiverse } from '../dist/services/relatedPostsRanking.js'
const recorded = JSON.parse(await readFile(new URL('./fixtures/related-posts-v2-recorded-live-regressions.json', import.meta.url), 'utf8'))
const score = (query, title, excerpt = '') => scoreRelatedPost(buildQueryProfile(query), { title, excerpt })

test('seen real-window LOCAL HTTP replay repairs finance/Rust and preserves all three trend results', async () => {
  const result = await replayRecorded()
  assert.equal(result.realZhihuRequests + result.realAiRequests + result.originalPagesOpened, 0)
  assert.equal(result.calls.length, 6)
  assert.ok(result.calls.every(c => c.count === '10'))
  const [trends, finance, rust] = result.cases
  assert.deepEqual(trends.before.map(i => i.id), trends.afterIds)
  assert.equal(trends.after.length, 3)
  assert.equal(finance.before.length, 0)
  assert.ok(finance.after.length > 0 && finance.after.length <= 3)
  assert.ok(finance.after.some(i => i.url === recorded.cases[1].items[0].Url))
  assert.equal(rust.before[1].id, 'zhihu-answer-2111422607320932492')
  assert.ok(rust.after.some(i => i.url === recorded.cases[2].items[6].Url))
  assert.ok(!rust.after.some(i => i.id === rust.before[1].id))
})
test('finance compound/industry relation works without company-specific vocabulary', () => {
  assert.deepEqual(buildQueryProfile('深度学习 融资').concepts.map(c => c.name), ['深度学习', '融资'])
  assert.ok(score('深度学习 融资', '某AI企业完成融资', '本轮资本支持其大模型研发'))
  const real = recorded.cases[1].items[0]
  assert.ok(score('深度学习 融资', real.Title, real.ContentText))
})
test('synthetic negative controls reject courses, unrelated reports, cross-field scattering and distant co-occurrence', () => {
  // Artificial controls, not recorded real posts.
  for (const [title, excerpt] of [
    ['深度学习课程优惠', '融资报名课程组合优惠'],
    ['深度学习融资课程', '培训机构报名活动'],
    ['融资周报', '另一段介绍深度学习算法'],
    ['深度学习方法', '融资市场周报'],
    ['AI' + '间隔'.repeat(60) + '融资', '分别出现的两个主题'],
    ['AI行业融资', '与人工智能无关，仅讨论其他行业融资'],
  ]) assert.equal(score('深度学习 融资', title, excerpt), undefined)
})
test('concurrency semantic support requires multiplicity and retains Rust/memory core requirements', () => {
  const real = recorded.cases[2].items[6]
  assert.ok(score('Rust 并发 内存', real.Title, real.ContentText))
  assert.ok(score('Rust 并发 内存', 'Rust内存布局', '大量异步状态同时存在，任务同时等待通知'))
  assert.equal(score('Rust 并发 内存', 'Rust内存布局', '一个异步任务顺序处理文件'), undefined)
  assert.equal(score('Rust 并发 内存', 'Go内存布局', '多个异步任务同时等待'), undefined)
  assert.equal(score('Rust 并发 内存', 'Rust任务模型', '多个异步任务同时等待'), undefined)
})
test('type is an exact relevance+interaction tie-break, never an additive reward', () => {
  const article = { post: { type: 'article' }, relevanceScore: 100, score: 100.013, index: 1 }
  const weak = { post: { type: 'answer' }, relevanceScore: 100, score: 100.004, index: 0 }
  assert.deepEqual(selectDiverse([{ ...article, score: 100.02, index: 2 }, weak, article], 3).map(x => x.index), [2, 1, 0])
  const tie = { ...weak, score: article.score }
  assert.deepEqual(selectDiverse([{ ...article, score: 100.02, index: 2 }, tie, article], 3).map(x => x.index), [2, 0, 1])
})
