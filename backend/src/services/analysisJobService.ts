import { randomUUID } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import { env } from '../config/env.js'
import { AnalyzeRequestSchema, type RoundtableAnalysis } from '../schemas/roundtable.js'
import { AppError } from '../utils/errors.js'
import { analyzeRoundtableDeep, type DeepAnalysisProgress } from './analysisService.js'

export type AnalysisJobStatus = 'queued' | 'running' | 'succeeded' | 'failed'

export interface AnalysisJobSnapshot {
  jobId: string
  status: AnalysisJobStatus
  query: string
  retrievalBudget: number
  progress: DeepAnalysisProgress
  result?: RoundtableAnalysis
  error?: { code: string; message: string }
  createdAt: string
  updatedAt: string
}

interface AnalysisJobRecord extends AnalysisJobSnapshot {
  input: { query: string; retrievalBudget: number }
}

const jobs = new Map<string, AnalysisJobRecord>()
const storePath = resolve(env.ANALYSIS_JOB_STORE_PATH)
let writeQueue = Promise.resolve()

export async function initializeAnalysisJobs() {
  jobs.clear()
  let loaded = 0
  try {
    const parsed = JSON.parse(await readFile(storePath, 'utf8')) as unknown
    if (Array.isArray(parsed)) {
      for (const value of parsed) {
        if (isJobRecord(value)) {
          jobs.set(value.jobId, value)
          loaded += 1
        }
      }
    }
  } catch (error) {
    if (!isMissingFileError(error)) {
      console.warn(`[jobs] unable to read task snapshot, starting with an empty queue: ${error instanceof Error ? error.message : 'unknown error'}`)
    }
  }

  const now = new Date().toISOString()
  let interrupted = 0
  for (const job of jobs.values()) {
    if (job.status === 'queued' || job.status === 'running') {
      job.status = 'failed'
      job.error = {
        code: 'ANALYSIS_JOB_INTERRUPTED',
        message: '服务曾重启，原分析任务已中断，请重新提交。',
      }
      job.updatedAt = now
      interrupted += 1
    }
  }

  const expired = removeExpiredTerminalJobs()
  if (loaded > 0 || interrupted > 0 || expired > 0) {
    await persistJobs()
  }
  return { loaded, interrupted, expired, retained: jobs.size }
}

export function startAnalysisJobSweeper() {
  const timer = setInterval(() => {
    void sweepAnalysisJobs().catch((error) => {
      console.error(`[jobs] task sweep failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    })
  }, env.ANALYSIS_JOB_SWEEP_INTERVAL_MS)
  timer.unref()
  return timer
}

export function flushAnalysisJobs() {
  return writeQueue
}

export async function createAnalysisJob(input: unknown) {
  await sweepAnalysisJobs()
  ensureCapacity()
  const request = AnalyzeRequestSchema.parse(input)
  const now = new Date().toISOString()
  const job: AnalysisJobRecord = {
    jobId: `job_${randomUUID()}`,
    status: 'queued',
    query: request.query,
    retrievalBudget: request.retrievalBudget,
    progress: {
      stage: 'queued',
      collectedSources: 0,
      targetSources: request.retrievalBudget,
    },
    input: request,
    createdAt: now,
    updatedAt: now,
  }

  jobs.set(job.jobId, job)
  await persistJobs()
  queueMicrotask(() => {
    void executeAnalysisJob(job)
  })
  return toSnapshot(job)
}

export async function getAnalysisJob(jobId: string) {
  await sweepAnalysisJobs()
  const job = jobs.get(jobId)
  if (!job) {
    throw new AppError(404, 'ANALYSIS_JOB_NOT_FOUND', '分析任务不存在或已过期。')
  }
  return toSnapshot(job)
}

async function executeAnalysisJob(job: AnalysisJobRecord) {
  job.status = 'running'
  touch(job)
  await persistJobs()
  try {
    const result = await withTimeout(
      analyzeRoundtableDeep(job.input, (progress) => {
        if (job.status !== 'running') {
          return
        }
        job.progress = progress
        touch(job)
        persistJobsInBackground()
      }),
      env.ANALYSIS_JOB_TIMEOUT_MS,
    )
    if (job.status !== 'running') {
      return
    }
    job.result = result
    job.status = 'succeeded'
    job.progress = {
      stage: 'analyzing',
      collectedSources: result.sources.length,
      targetSources: job.retrievalBudget,
    }
  } catch (error) {
    if (job.status === 'running') {
      job.status = 'failed'
      job.error = error instanceof AppError
        ? { code: error.code, message: error.message }
        : { code: 'INTERNAL_ERROR', message: '分析任务执行失败。' }
    }
  } finally {
    touch(job)
    await persistJobs()
  }
}

async function sweepAnalysisJobs() {
  const now = Date.now()
  let changed = false
  for (const job of jobs.values()) {
    if ((job.status === 'queued' || job.status === 'running')
      && now - Date.parse(job.createdAt) > env.ANALYSIS_JOB_TIMEOUT_MS) {
      job.status = 'failed'
      job.error = {
        code: 'ANALYSIS_JOB_TIMEOUT',
        message: '分析任务超过执行时间限制。',
      }
      touch(job)
      changed = true
    }
  }
  if (removeExpiredTerminalJobs() > 0) {
    changed = true
  }
  if (changed) {
    await persistJobs()
  }
}

function removeExpiredTerminalJobs() {
  const now = Date.now()
  let removed = 0
  for (const [jobId, job] of jobs) {
    const isTerminal = job.status === 'succeeded' || job.status === 'failed'
    if (isTerminal && now - Date.parse(job.updatedAt) > env.ANALYSIS_JOB_TTL_MS) {
      jobs.delete(jobId)
      removed += 1
    }
  }
  return removed
}

function ensureCapacity() {
  if (jobs.size < env.ANALYSIS_JOB_MAX_COUNT) {
    return
  }

  const terminalJobs = [...jobs.values()]
    .filter((job) => job.status === 'succeeded' || job.status === 'failed')
    .sort((left, right) => Date.parse(left.updatedAt) - Date.parse(right.updatedAt))

  while (jobs.size >= env.ANALYSIS_JOB_MAX_COUNT && terminalJobs.length > 0) {
    const oldest = terminalJobs.shift()
    if (oldest) {
      jobs.delete(oldest.jobId)
    }
  }

  if (jobs.size >= env.ANALYSIS_JOB_MAX_COUNT) {
    throw new AppError(429, 'ANALYSIS_JOB_QUEUE_FULL', '当前分析任务较多，请稍后再试。')
  }
}

function persistJobs() {
  const payload = JSON.stringify([...jobs.values()])
  writeQueue = writeQueue.then(async () => {
    await mkdir(dirname(storePath), { recursive: true })
    await writeFile(storePath, payload, 'utf8')
  })
  return writeQueue
}

function persistJobsInBackground() {
  void persistJobs().catch((error) => {
    console.error(`[jobs] unable to save task snapshot: ${error instanceof Error ? error.message : 'unknown error'}`)
  })
}

function touch(job: AnalysisJobRecord) {
  job.updatedAt = new Date().toISOString()
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      reject(new AppError(504, 'ANALYSIS_JOB_TIMEOUT', '分析任务超过执行时间限制。'))
    }, timeoutMs)

    promise.then(
      (value) => {
        clearTimeout(timer)
        resolvePromise(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function toSnapshot(job: AnalysisJobRecord): AnalysisJobSnapshot {
  const { input: _input, ...snapshot } = job
  return structuredClone(snapshot)
}

function isJobRecord(value: unknown): value is AnalysisJobRecord {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Partial<AnalysisJobRecord>
  return typeof record.jobId === 'string'
    && typeof record.query === 'string'
    && typeof record.retrievalBudget === 'number'
    && typeof record.createdAt === 'string'
    && typeof record.updatedAt === 'string'
    && ['queued', 'running', 'succeeded', 'failed'].includes(record.status ?? '')
    && Boolean(record.input)
}

function isMissingFileError(error: unknown) {
  return Boolean(error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT')
}
