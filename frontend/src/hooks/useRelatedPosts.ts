import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isCancelledError, LOCAL_ERROR_CODES, toApiError } from '@/api/errors'
import { getRelatedPosts } from '@/api/topics/relatedPostsApi'
import type { RelatedMode, RelatedPost } from '@/api/topics/relatedPostsApi'

export type RelatedStatus = 'idle' | 'loading' | 'ready' | 'empty' | 'error' | 'unsupported'
export interface RelatedPostsState {
  status: RelatedStatus
  posts: RelatedPost[]
  mode?: RelatedMode
  query: string
  generatedAt?: string
  errorCode?: string
  errorStatus?: number
  retryable: boolean
}
export interface RelatedPostsResult extends RelatedPostsState {
  retry: () => void
}
const RETRY_DELAY_MS = 600
const initial = (query: string): RelatedPostsState => ({
  query,
  status: query ? 'loading' : 'idle',
  posts: [],
  retryable: false,
})
function backoff(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted) return resolve()
    const done = () => {
      clearTimeout(timer)
      signal.removeEventListener('abort', done)
      resolve()
    }
    const timer = setTimeout(done, RETRY_DELAY_MS)
    signal.addEventListener('abort', done, { once: true })
  })
}
/** No session-wide error latch: only ENDPOINT_NOT_FOUND marks the current request unsupported. */
export function useRelatedPosts(input: string): RelatedPostsResult {
  const query = input.trim()
  const [attempt, setAttempt] = useState(0)
  // Identity changes even for A → B → A, so an old A snapshot cannot flash back.
  const request = useMemo(() => ({ query, attempt }), [query, attempt])
  const [snapshot, setSnapshot] = useState(() => ({ request, value: initial(query) }))
  const active = useRef<AbortController | null>(null)
  const state = snapshot.request === request ? snapshot.value : initial(query)
  useEffect(() => {
    if (!request.query) return
    const controller = new AbortController()
    active.current = controller
    const current = () => !controller.signal.aborted
    void (async () => {
      for (let retries = 0; retries <= 1; retries++) {
        try {
          const response = await getRelatedPosts(request.query, controller.signal)
          if (current())
            setSnapshot({
              request,
              value: {
                ...response,
                status: response.posts.length ? 'ready' : 'empty',
                retryable: false,
              },
            })
          return
        } catch (cause) {
          const error = toApiError(cause)
          if (!current() || isCancelledError(error)) return
          const transient =
            error.code === LOCAL_ERROR_CODES.network || error.code === LOCAL_ERROR_CODES.timeout
          if (transient && retries === 0) {
            await backoff(controller.signal)
            if (!current()) return
            continue
          }
          const unsupported = error.code === 'ENDPOINT_NOT_FOUND'
          const retryable =
            !unsupported &&
            error.status !== 400 &&
            error.status !== 401 &&
            error.status !== 403 &&
            (transient ||
              error.status === 429 ||
              (error.status !== undefined && error.status >= 500) ||
              error.retryable)
          setSnapshot({
            request,
            value: {
              query: request.query,
              posts: [],
              status: unsupported ? 'unsupported' : 'error',
              errorCode: error.code,
              errorStatus: error.status,
              retryable,
            },
          })
          return
        }
      }
    })()
    return () => {
      controller.abort()
      if (active.current === controller) active.current = null
    }
  }, [request])
  const retryable = state.retryable
  const retry = useCallback(() => {
    if (!query || !retryable) return
    active.current?.abort()
    setAttempt((value) => value + 1)
  }, [query, retryable])
  return { ...state, retry }
}
