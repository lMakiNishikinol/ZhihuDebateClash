import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

test('marks queued and running jobs as interrupted after restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'roundtable-jobs-'))
  const storePath = join(directory, 'analysis-jobs.json')
  const now = new Date().toISOString()
  const fixture = ['queued', 'running'].map((status, index) => ({
    jobId: `job_recovery_${index}`,
    status,
    query: '测试问题',
    retrievalBudget: 10,
    progress: { stage: status === 'queued' ? 'queued' : 'searching', collectedSources: 0, targetSources: 10 },
    input: { query: '测试问题', retrievalBudget: 10 },
    createdAt: now,
    updatedAt: now,
  }))
  await writeFile(storePath, JSON.stringify(fixture), 'utf8')

  process.env.ANALYSIS_JOB_STORE_PATH = storePath
  process.env.ANALYSIS_JOB_TTL_MS = '900000'
  const service = await import('../dist/services/analysisJobService.js')

  try {
    const recovery = await service.initializeAnalysisJobs()
    assert.equal(recovery.interrupted, 2)
    assert.equal((await service.getAnalysisJob('job_recovery_0')).status, 'failed')
    assert.equal((await service.getAnalysisJob('job_recovery_1')).error.code, 'ANALYSIS_JOB_INTERRUPTED')

    const persisted = JSON.parse(await readFile(storePath, 'utf8'))
    assert.ok(persisted.every((job) => job.status === 'failed'))
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
