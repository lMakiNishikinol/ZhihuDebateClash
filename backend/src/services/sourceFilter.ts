import { env } from '../config/env.js'

export interface SourceCandidate {
  title: string
  author?: string
  url: string
  excerpt: string
  contentType?: string
  contentId?: string
  voteUpCount?: number
  favoriteCount?: number
  authorityLevel?: number
  editTime?: number
}

export interface SourceFilterStats {
  input: number
  kept: number
  filteredByType: number
  filteredByDate: number
  filteredByContent: number
  duplicates: number
  unknownDate: number
}

export interface SourceFilterResult {
  items: SourceCandidate[]
  stats: SourceFilterStats
}

const ALLOWED_CONTENT_TYPES = new Set(['answer', 'article'])

export function filterAndRankCandidates(candidates: SourceCandidate[], now = new Date()): SourceFilterResult {
  const stats: SourceFilterStats = {
    input: candidates.length,
    kept: 0,
    filteredByType: 0,
    filteredByDate: 0,
    filteredByContent: 0,
    duplicates: 0,
    unknownDate: 0,
  }
  const cutoff = new Date(now)
  cutoff.setFullYear(cutoff.getFullYear() - env.SOURCE_LOOKBACK_YEARS)
  const byKey = new Map<string, SourceCandidate>()

  for (const candidate of candidates) {
    const contentType = candidate.contentType?.trim().toLowerCase() || ''
    if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
      stats.filteredByType += 1
      continue
    }
    if (!candidate.title.trim() || !candidate.excerpt.trim() || !candidate.url.trim()) {
      stats.filteredByContent += 1
      continue
    }

    const editedAt = toDate(candidate.editTime)
    if (editedAt && editedAt < cutoff) {
      stats.filteredByDate += 1
      continue
    }
    if (!editedAt) {
      stats.unknownDate += 1
    }

    const key = candidate.contentId || canonicalUrl(candidate.url)
    const existing = byKey.get(key)
    if (existing) {
      stats.duplicates += 1
      if (rankScore(candidate) > rankScore(existing)) {
        byKey.set(key, candidate)
      }
      continue
    }
    byKey.set(key, candidate)
  }

  const items = [...byKey.values()].sort(compareCandidates)
  stats.kept = items.length
  return { items, stats }
}

export function rankScore(candidate: SourceCandidate) {
  const likes = Math.log1p(Math.max(0, candidate.voteUpCount || 0))
  const favorites = Math.log1p(Math.max(0, candidate.favoriteCount || 0))
  const authority = Math.min(4, Math.max(0, candidate.authorityLevel || 0)) / 4
  return likes * 0.55 + favorites * 0.35 + authority * 0.1
}

function compareCandidates(left: SourceCandidate, right: SourceCandidate) {
  const scoreDiff = rankScore(right) - rankScore(left)
  if (scoreDiff !== 0) {
    return scoreDiff
  }
  return (right.voteUpCount || 0) - (left.voteUpCount || 0)
}

function canonicalUrl(value: string) {
  try {
    const url = new URL(value)
    url.search = ''
    url.hash = ''
    return url.toString().replace(/\/$/, '').toLowerCase()
  } catch {
    return value.trim().toLowerCase()
  }
}

function toDate(unixSeconds?: number) {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) {
    return null
  }
  const date = new Date(unixSeconds * 1000)
  return Number.isNaN(date.getTime()) ? null : date
}
