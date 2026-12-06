import test from 'node:test'
import assert from 'node:assert/strict'

import { filterAndRankCandidates } from '../dist/services/sourceFilter.js'

test('filters content type and date, deduplicates URLs, and ranks engagement', () => {
  const now = new Date('2026-12-03T00:00:00.000Z')
  const current = Math.floor(new Date('2026-01-01T00:00:00.000Z').getTime() / 1000)
  const old = Math.floor(new Date('2023-01-01T00:00:00.000Z').getTime() / 1000)
  const result = filterAndRankCandidates(
    [
      {
        title: '高赞回答',
        url: 'https://www.zhihu.com/answer/1?utm_source=test',
        excerpt: '有效摘要',
        contentType: 'Answer',
        editTime: current,
        commentCount: 50,
        voteUpCount: 1000,
        favoriteCount: 300,
      },
      {
        title: '重复低赞回答',
        url: 'https://www.zhihu.com/answer/1',
        excerpt: '有效摘要',
        contentType: 'Answer',
        editTime: current,
        voteUpCount: 1,
        favoriteCount: 0,
      },
      {
        title: '旧文章',
        url: 'https://zhuanlan.zhihu.com/p/2',
        excerpt: '有效摘要',
        contentType: 'Article',
        editTime: old,
      },
      {
        title: '问题本身',
        url: 'https://www.zhihu.com/question/3',
        excerpt: '有效摘要',
        contentType: 'Question',
        editTime: current,
      },
    ],
    now,
  )

  assert.equal(result.items.length, 1)
  assert.equal(result.items[0]?.title, '高赞回答')
  assert.equal(result.stats.duplicates, 1)
  assert.equal(result.stats.filteredByDate, 1)
  assert.equal(result.stats.filteredByType, 1)
})

test('prioritizes replies, then favorites and likes, while demoting missing engagement', () => {
  const common = {
    excerpt: '有效摘要',
    contentType: 'Answer',
  }
  const result = filterAndRankCandidates([
    { ...common, title: '互动未知', url: 'https://www.zhihu.com/answer/10' },
    { ...common, title: '高赞', url: 'https://www.zhihu.com/answer/11', voteUpCount: 100 },
    { ...common, title: '高收藏', url: 'https://www.zhihu.com/answer/12', favoriteCount: 100, voteUpCount: 1 },
    { ...common, title: '高回复', url: 'https://www.zhihu.com/answer/13', commentCount: 100, favoriteCount: 1, voteUpCount: 1 },
  ])

  assert.deepEqual(result.items.map((item) => item.title), ['高回复', '高收藏', '高赞', '互动未知'])
  assert.equal(result.stats.unknownEngagement, 1)
})


test('unknown interaction count refers to deduplicated retained sources, including zero as known data', () => {
 const common = { title: '测试来源', excerpt: '测试摘要', contentType: 'Answer' }
 const url = 'https://www.zhihu.com/question/1/answer/1'
 const duplicateUnknown = filterAndRankCandidates([{...common, url}, {...common, url: url+'?tracking=1'}])
 assert.equal(duplicateUnknown.stats.duplicates, 1)
 assert.equal(duplicateUnknown.stats.unknownEngagement, 1)
 const knownDuplicate = filterAndRankCandidates([{...common, url}, {...common, url, commentCount: 0}])
 assert.equal(knownDuplicate.stats.unknownEngagement, 0)
 assert.equal(knownDuplicate.items[0].commentCount, 0)
})
