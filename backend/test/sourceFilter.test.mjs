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
