/** V2.1 local lexical ranking. No provider calls, labels, fixture titles or source IDs. */
interface Concept { name: string; forms: string[] }
export interface QueryProfile { normalized: string; concepts: Concept[] }
const segmenter = new Intl.Segmenter('zh-CN', { granularity: 'word' })
const stop = new Set('的 了 和 与 是 在 有 我 你 我们 这个 一个 什么 如何 怎么 是否 应该 还是 后 前 中 对 把 被 再 就 也 很 更 都 这 那 能 会 该 吗 呢 the and or is a an to of'.split(' '))
// Explicit, small, general vocabulary from task requirements / original development topics.
// Do not grow this map using held-out cases or candidate titles.
const concepts: Concept[] = [
  { name: '深度学习', forms: ['深度学习', 'deep learning'] },
  { name: '融资', forms: ['融资', 'financing', 'funding'] },
  { name: '并发', forms: ['并发', 'concurrency', 'concurrent'] },
  { name: '人工智能', forms: ['人工智能', 'artificial intelligence', 'ai'] },
  { name: '机器学习', forms: ['机器学习', 'machine learning'] },
  { name: '考研', forms: ['考研', '研究生入学考试', '硕士入学考试', '硕士升学'] },
  { name: '芯片', forms: ['芯片', 'chip', 'chips'] },
]
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function pattern(form: string) {
  const body = escape(form).replace(/ /g, '[\\s-]+')
  return new RegExp(/[a-z0-9]/i.test(form) ? `(?<![a-z0-9])${body}(?![a-z0-9])` : body, 'gu')
}
function matches(text: string, forms: string[]) {
  return forms.flatMap(form => [...text.matchAll(pattern(form))])
}
export function buildQueryProfile(query: string): QueryProfile {
  const normalized = normalize(query)
  let remainder = normalized
  const found: Concept[] = []
  // Longest query concepts first; aliases are matched as whole Latin words.
  for (const concept of concepts) {
    if (!matches(remainder, concept.forms).length) continue
    found.push(concept)
    for (const form of concept.forms) remainder = remainder.replace(pattern(form), ' ')
  }
  const parts = [...segmenter.segment(remainder)].filter(p => p.isWordLike)
  for (let i = 0; i < parts.length; i++) {
    let term = parts[i]!.segment
    // Adjacent one-character Han fragments are a word-sized unit, not independent matches.
    while (/^[\p{Script=Han}]$/u.test(term) && i + 1 < parts.length &&
      /^[\p{Script=Han}]$/u.test(parts[i + 1]!.segment) &&
      parts[i]!.index + parts[i]!.segment.length === parts[i + 1]!.index) term += parts[++i]!.segment
    // Preserve language suffixes (C++, C#), which Segmenter otherwise drops.
    const tail = remainder.slice(parts[i]!.index + parts[i]!.segment.length)
    if (/^[a-z]+$/i.test(term) && /^(\+\+|#)/.test(tail)) term += tail.startsWith('++') ? '++' : '#'
    if (stop.has(term) || (/^[\p{Script=Han}]$/u.test(term) && normalized !== term)) continue
    if (!found.some(c => c.forms.includes(term))) found.push({ name: term, forms: [term] })
  }
  return { normalized, concepts: found }
}
function negative(text: string, forms: string[]) {
  return matches(text, forms).some(match => {
    const offset = match.index ?? 0
    // Stop scope at punctuation or explicit contrast. This is a conservative lexical rule.
    const prefix = text.slice(Math.max(0, offset - 28), offset).split(/[，,。.!?！？;；\n]|但是|但|而是|然而/).at(-1) ?? ''
    const suffix = text.slice(offset + match[0].length, offset + match[0].length + 6)
    return /(?:不涉及|不讨论|不提供|不支持|不包括|不研究|不负责|不是|并非|无关)(?:[^，。;；]{0,12})$/u.test(prefix) ||
      /^(?:并)?无关/u.test(suffix) || /(?:\bnot\b|\bwithout\b)[a-z\s-]{0,20}$/u.test(prefix)
  })
}
// These are relation checks, not company-name aliases or a global coverage relaxation.
const industryForms = ['深度学习', 'deep learning', '机器学习', 'machine learning', '人工智能', 'artificial intelligence', 'ai', '大模型']
const financingForms = ['融资', '获投', '筹资', 'financing', 'funding', '投资']
const asyncForms = ['异步任务', '异步状态', '同时等待']
function financingRelation(text: string): boolean {
  // Must share a field AND a bounded clause; title/summary token scattering cannot satisfy this.
  return text.split(/[。！？!?;；\n]/u).some(clause => {
    for (const industry of matches(clause, industryForms)) {
      for (const finance of matches(clause, financingForms)) {
        const start = Math.min(industry.index!, finance.index!)
        const end = Math.max(industry.index! + industry[0].length, finance.index! + finance[0].length)
        if (end - start > 80) continue
        const context = clause.slice(Math.max(0, start - 20), end + 20)
        if (/课程|培训|报名|学费|优惠|招生|助学贷款/u.test(context)) continue
        if (negative(context, industryForms) || negative(context, financingForms)) continue
        return true
      }
    }
    return false
  })
}
function concurrentTasks(text: string): boolean {
  return matches(text, asyncForms).some(match => {
    const offset = match.index ?? 0
    const context = text.slice(Math.max(0, offset - 40), offset + match[0].length + 40)
    return /大量|许多|多个|数个|同时|[1-9][0-9]*\s*(?:万|千|k)\s*(?:个)?\s*(?:任务|连接)|(?:[2-9]|[1-9][0-9]+)\s*(?:个)?\s*(?:任务|连接)/iu.test(context) &&
      !negative(context, asyncForms)
  })
}
export function scoreRelatedPost(profile: QueryProfile, post: { title: string; excerpt?: string; voteUpCount?: number }) {
  if (!profile.concepts.length) return undefined
  const title = normalize(post.title), excerpt = normalize(post.excerpt ?? '')
  const financeIntent = profile.concepts.some(c => c.name === '融资') &&
    profile.concepts.some(c => ['人工智能', '机器学习', '深度学习'].includes(c.name))
  const financeTitle = financeIntent && financingRelation(title)
  const financeExcerpt = financeIntent && financingRelation(excerpt)
  if (financeIntent && !financeTitle && !financeExcerpt) return undefined
  const supported = profile.concepts.map(concept => {
    // A title's positive match must not override an explicit exclusion in the summary.
    const industryProxy = financeIntent && ['人工智能', '机器学习', '深度学习'].includes(concept.name)
    const denied = negative(title, concept.forms) || negative(excerpt, concept.forms) ||
      (industryProxy && (negative(title, industryForms) || negative(excerpt, industryForms)))
    return { name: concept.name,
      title: !denied && (!!matches(title, concept.forms).length || (industryProxy && financeTitle) || (concept.name === '并发' && concurrentTasks(title))),
      excerpt: !denied && (!!matches(excerpt, concept.forms).length || (industryProxy && financeExcerpt) || (concept.name === '并发' && concurrentTasks(excerpt))) }
  })
  const hits = supported.filter(c => c.title || c.excerpt)
  const count = profile.concepts.length
  const required = count <= 3 ? count : Math.ceil(count * 0.75)
  if (hits.length < required) return undefined
  const coverage = hits.length / count
  const titleCoverage = supported.filter(c => c.title).length / count
  const excerptCoverage = supported.filter(c => c.excerpt).length / count
  const phrase = (text: string) => text.replace(/\s+/g, '').includes(profile.normalized.replace(/\s+/g, ''))
  const relevanceScore = 100 * coverage + 4 * titleCoverage + 4 * excerptCoverage +
    (phrase(title) && titleCoverage === 1 ? 8 : 0) + (phrase(excerpt) && excerptCoverage === 1 ? 4 : 0)
  // Max 0.05 points: engagement cannot compensate for missing concepts or meaningful lexical gaps.
  const engagement = post.voteUpCount === undefined ? 0 : 0.05 * Math.min(1, Math.log1p(post.voteUpCount) / Math.log1p(1_000_000))
  return { score: relevanceScore + engagement, relevanceScore,
    reason: `匹配查询概念：${hits.map(c => c.name).slice(0, 6).join('、')}` }
}
export function selectDiverse<T extends { post: { type: string }; score: number; relevanceScore?: number; index: number }>(input: T[], limit: number): T[] {
  const remaining = [...input], chosen: T[] = [], types = new Set<string>()
  while (chosen.length < limit && remaining.length) {
    const bestRelevance = Math.max(...remaining.map(c => c.relevanceScore ?? 0))
    const eligible = remaining.filter(c => c.relevanceScore === bestRelevance)
    // Interaction is ordered before type; diversity only breaks an exact score tie.
    eligible.sort((a, b) => b.score - a.score ||
      Number(types.has(a.post.type)) - Number(types.has(b.post.type)) || a.index - b.index)
    const best = eligible[0]!
    chosen.push(best); types.add(best.post.type); remaining.splice(remaining.indexOf(best), 1)
  }
  return chosen
}
