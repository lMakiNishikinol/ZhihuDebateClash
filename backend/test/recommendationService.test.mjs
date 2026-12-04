import assert from 'node:assert/strict'
import test from 'node:test'

import { rankHotItems } from '../dist/services/recommendationService.js'

test('ranks hot topics matching favorite interests first', () => {
  const hotItems = [
    { Title: '今年有哪些值得看的电影？', Url: 'https://www.zhihu.com/question/1', ThumbnailUrl: '', Summary: '电影推荐' },
    { Title: 'AI 时代程序员应该学习什么？', Url: 'https://www.zhihu.com/question/2', ThumbnailUrl: '', Summary: '人工智能与编程能力' },
  ]
  const favorites = [
    { Title: '人工智能如何影响软件开发？', Summary: '程序员与 AI 工具' },
  ]

  const ranked = rankHotItems(hotItems, favorites)
  assert.equal(ranked[0].title, 'AI 时代程序员应该学习什么？')
  assert.equal(ranked[0].reason, '与你的收藏兴趣相关')
})
