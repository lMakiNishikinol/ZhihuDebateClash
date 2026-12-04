import { useEffect, useRef, useState } from 'react'
import { createAnalysisJob, getAnalysisJob } from '@/api/roundtable/roundtableApi'
import type { AnalysisJob, RoundtableAnalysis } from '@/api/roundtable/types'
import { isTransient, requestError, userError } from '@/api/errors'
import type { UserError } from '@/api/errors'

export interface AnalysisState {
  phase: 'idle' | 'loading' | 'success' | 'error'
  query: string
  job?: AnalysisJob
  result?: RoundtableAnalysis
  error?: UserError
  reconnecting?: boolean
}
export function useAnalysis() {
  const [state, setState] = useState<AnalysisState>({ phase: 'idle', query: '' })
  const generation = useRef(0)
  const active = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const stop = () => {
    generation.current += 1
    active.current?.abort()
    clearTimeout(timer.current)
  }
  useEffect(
    () => () => {
      generation.current += 1
      active.current?.abort()
      clearTimeout(timer.current)
    },
    [],
  )

  const submit = async (input: string) => {
    const query = input.trim()
    stop()
    const run = generation.current
    if (!query || query.length > 300) {
      setState({ phase: 'error', query, error: userError('INVALID_REQUEST') })
      return
    }
    const controller = new AbortController()
    active.current = controller
    const current = () => generation.current === run && !controller.signal.aborted
    setState({ phase: 'loading', query })
    let failures = 0
    const accept = (job: AnalysisJob) => {
      if (!current()) return true
      if (job.status === 'failed') {
        setState({
          phase: 'error',
          query,
          job,
          error: userError(job.error?.code ?? 'INTERNAL_ERROR'),
        })
        return true
      }
      if (job.status === 'succeeded') {
        setState(
          job.result
            ? { phase: 'success', query, job, result: job.result }
            : { phase: 'error', query, error: userError('INTERNAL_ERROR') },
        )
        return true
      }
      setState({ phase: 'loading', query, job })
      return false
    }
    const poll = async (jobId: string) => {
      try {
        const job = await getAnalysisJob(jobId, controller.signal)
        if (accept(job)) return
        failures = 0
        timer.current = setTimeout(() => void poll(jobId), 1800)
      } catch (error) {
        if (!current()) return
        failures += 1
        if (isTransient(error) && failures <= 5) {
          setState((previous) => ({ ...previous, reconnecting: true }))
          timer.current = setTimeout(
            () => void poll(jobId),
            Math.min(3000 + (failures - 1) * 1000, 5000),
          )
        } else {
          setState({ phase: 'error', query, error: requestError(error) })
        }
      }
    }
    try {
      const job = await createAnalysisJob(query, controller.signal)
      if (!accept(job)) timer.current = setTimeout(() => void poll(job.jobId), 1800)
    } catch (error) {
      if (current()) setState({ phase: 'error', query, error: requestError(error) })
    }
  }
  const reset = () => {
    stop()
    setState({ phase: 'idle', query: '' })
  }
  return { state, submit, reset }
}
