/**
 * 「这个标签页正在看哪个分析任务」的跨页记录。
 *
 * 分析任务在后端是异步的（终态大约保留 15 分钟），但轮询只活在房间页的组件
 * 生命周期里：切到大厅 / 提问页或刷新都会卸载组件。这里把最近一次提交的
 * `{ jobId, query }` 写进 sessionStorage（关掉标签页即失效），回到房间时按
 * jobId 恢复轮询，而不是重新 POST 一个新任务。
 *
 * 可用性兜底与 `useKanshanChat` 一致：隐私模式下访问 sessionStorage 可能直接抛错，
 * 这里退化成内存记录，保证同一次页面会话里切页仍然不重复创建任务。
 */

export interface StoredAnalysisJob {
  jobId: string
  query: string
}

const STORAGE_KEY = 'roundtable:analysis-job'

/** sessionStorage 不可用时的兜底，只在内存里活一次页面会话 */
let memoryRecord: StoredAnalysisJob | null = null

function sessionStorageOf(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    // 隐私模式下连访问 window.sessionStorage 都会抛
    return null
  }
}

function parseRecord(raw: string): StoredAnalysisJob | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null) return null
    const record = value as Partial<StoredAnalysisJob>
    if (typeof record.jobId !== 'string' || record.jobId === '') return null
    if (typeof record.query !== 'string' || record.query === '') return null
    return { jobId: record.jobId, query: record.query }
  } catch {
    return null
  }
}

/** 读取记录；没有记录、内容损坏或存储不可用都返回 null，绝不抛错 */
export function readAnalysisJob(): StoredAnalysisJob | null {
  const storage = sessionStorageOf()
  if (!storage) return memoryRecord

  try {
    const raw = storage.getItem(STORAGE_KEY)
    return (raw ? parseRecord(raw) : null) ?? memoryRecord
  } catch {
    return memoryRecord
  }
}

/** 覆盖记录：新提交的任务天然取代上一个，不同议题靠记录里的 query 区分 */
export function saveAnalysisJob(record: StoredAnalysisJob): void {
  memoryRecord = { jobId: record.jobId, query: record.query }

  const storage = sessionStorageOf()
  if (!storage) return
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(memoryRecord))
  } catch {
    // 配额满或写入被拒：只留内存副本，不影响本次会话内的恢复
  }
}

/** 用户主动取消、任务已过期（404）或回到初始态时清除记录 */
export function clearAnalysisJob(): void {
  memoryRecord = null

  const storage = sessionStorageOf()
  if (!storage) return
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    // 存储不可用时没有记录要清
  }
}
