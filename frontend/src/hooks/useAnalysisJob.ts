import { useCallback, useEffect, useMemo, useRef } from 'react'

import { ApiError, isCancelledError } from '@/api/errors'
import { createAnalysisJob, getAnalysisJob } from '@/api/roundtable/roundtableApi'
import { isTerminalJobStatus } from '@/api/roundtable/types'
import type {
  AnalysisJob,
  AnalysisProgress,
  AnalyzeRequestInput,
  RoundtableAnalysis,
} from '@/api/roundtable/types'

/** 文档 5.2：常规间隔 1.5～2 秒 */
const POLL_INTERVAL_MS = 1800
/** 文档 5.2：连续网络失败时退避到 3～5 秒 */
const POLL_RETRY_INTERVAL_MS = 4000
/** 连续失败超过这个次数就判定任务失败，避免无限轮询 */
const MAX_CONSECUTIVE_FAILURES = 3

export interface UseAnalysisJobCallbacks {
  /** 新任务创建成功（拿到 jobId 与后端确认的 query）时触发，早于第一次轮询 */
  onCreated?: (jobId: string, query: string) => void
  /** 每次拿到新的 progress 快照时触发，包括创建或恢复后的首个快照 */
  onProgress?: (progress: AnalysisProgress) => void
  /** 任务进入 succeeded 时触发一次 */
  onSucceeded?: (result: RoundtableAnalysis) => void
  /** 任务进入 failed，或创建/轮询请求本身失败时触发一次 */
  onFailed?: (error: ApiError) => void
}

export interface UseAnalysisJobResult {
  /** 提交一次新的分析请求；内部会先取消上一个未完成的任务 */
  submit: (input: AnalyzeRequestInput) => void
  /**
   * 按已有 jobId 恢复任务：立刻查一次快照，任务还在跑就继续轮询。
   * 绝不调用创建接口，用于切页 / 刷新后回到房间。
   */
  resume: (jobId: string) => void
  /** 主动取消当前任务。取消不触发 onFailed */
  cancel: () => void
}

/** 可被 abort 提前唤醒的延时，取消时立即返回而不用等满整个间隔 */
function delay(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve()
      return
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, milliseconds)
    function onAbort() {
      clearTimeout(timer)
      resolve()
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 把任务快照里的 error 字段转成统一的 ApiError */
function jobErrorToApiError(job: AnalysisJob): ApiError {
  const message = job.error?.message || '分析任务执行失败。'
  const code = job.error?.code || 'INTERNAL_ERROR'
  return new ApiError(code, message)
}

/** 首帧快照的来源：新任务 POST，恢复任务 GET */
type JobLoader = (signal: AbortSignal) => Promise<AnalysisJob>

/**
 * 管理「创建 / 恢复任务 → 轮询 → 终态」的完整生命周期，不持有任何展示状态。
 *
 * 防止旧任务覆盖新结果靠两层机制：
 * 1. `tokenRef` 单调递增，每次 submit / resume / cancel / 卸载都会 +1；
 *    所有异步步骤在写状态前都比对 token，过期直接 return。
 * 2. 每次发起都 abort 上一条链路，在途的 HTTP 与等待中的定时器都会被真正取消。
 *
 * 卸载只让本组件的链路失效，不动后端的任务：任务标识由调用方持久化，
 * 页面重新挂载后用 `resume` 接回去，而不是重新创建。
 */
export function useAnalysisJob(callbacks: UseAnalysisJobCallbacks = {}): UseAnalysisJobResult {
  // 回调存 ref，避免其身份变化导致轮询链路重建。
  // 赋值放在 effect 中，不在渲染期间写 ref。
  const callbacksRef = useRef(callbacks)
  useEffect(() => {
    callbacksRef.current = callbacks
  })

  /** 当前有效链路的序号，只有持有最新 token 的异步流程允许写入状态 */
  const tokenRef = useRef(0)
  const controllerRef = useRef<AbortController | null>(null)

  const stop = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const cancel = useCallback(() => {
    tokenRef.current += 1
    stop()
  }, [stop])

  /** 把一条链路推到终态；`load` 决定首帧快照从哪来 */
  const drive = useCallback(
    async (token: number, signal: AbortSignal, load: JobLoader, announceCreated: boolean) => {
      const isStale = () => token !== tokenRef.current

      try {
        let job = await load(signal)
        if (isStale()) {
          return
        }

        // 恢复任务不重新「创建」，所以不回调 onCreated
        if (announceCreated) {
          callbacksRef.current.onCreated?.(job.jobId, job.query)
        }
        callbacksRef.current.onProgress?.(job.progress)

        let failures = 0
        while (!isTerminalJobStatus(job.status)) {
          await delay(failures > 0 ? POLL_RETRY_INTERVAL_MS : POLL_INTERVAL_MS, signal)
          if (isStale()) {
            return
          }

          try {
            job = await getAnalysisJob(job.jobId, { signal })
            failures = 0
          } catch (error) {
            if (isStale() || isCancelledError(error)) {
              return
            }

            // 任务已被后端清理（重启、过期）没有重试价值，直接失败
            const fatal =
              error instanceof ApiError &&
              (error.code === 'ANALYSIS_JOB_NOT_FOUND' || error.requiresLogin)
            failures += 1
            if (fatal || failures >= MAX_CONSECUTIVE_FAILURES) {
              callbacksRef.current.onFailed?.(error as ApiError)
              return
            }
            continue
          }

          if (isStale()) {
            return
          }
          callbacksRef.current.onProgress?.(job.progress)
        }

        if (job.status === 'succeeded' && job.result) {
          callbacksRef.current.onSucceeded?.(job.result)
          return
        }
        if (job.status === 'failed') {
          callbacksRef.current.onFailed?.(jobErrorToApiError(job))
        }
      } catch (error) {
        if (isStale() || isCancelledError(error)) {
          return
        }
        callbacksRef.current.onFailed?.(error as ApiError)
      }
    },
    [],
  )

  /** 起一条新链路：换 token、换 AbortController，旧链路自动作废 */
  const start = useCallback(
    (load: JobLoader, announceCreated: boolean) => {
      tokenRef.current += 1
      const token = tokenRef.current
      stop()

      const controller = new AbortController()
      controllerRef.current = controller
      void drive(token, controller.signal, load, announceCreated)
    },
    [drive, stop],
  )

  const submit = useCallback(
    (input: AnalyzeRequestInput) => {
      start((signal) => createAnalysisJob(input, { signal }), true)
    },
    [start],
  )

  const resume = useCallback(
    (jobId: string) => {
      start((signal) => getAnalysisJob(jobId, { signal }), false)
    },
    [start],
  )

  // 组件卸载（路由切换）：只让 token 失效并中止在途请求与定时器，
  // 后端任务与持久化的 jobId 保留，下次挂载可以 resume 回来。
  useEffect(() => {
    return () => {
      tokenRef.current += 1
      controllerRef.current?.abort()
      controllerRef.current = null
    }
  }, [])

  // 返回稳定的对象：调用方常把它放进 effect 依赖，每次渲染换新引用会引发重复订阅。
  return useMemo(() => ({ submit, resume, cancel }), [submit, resume, cancel])
}
