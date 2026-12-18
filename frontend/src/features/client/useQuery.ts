import { useEffect, useState } from 'react'

type Request<T> = (signal: AbortSignal) => Promise<T>
type Result<T> = { request: Request<T>; data: T } | { request: Request<T>; error: unknown }

export interface QueryResult<T> {
  result: Result<T> | undefined
  retry: () => void
}

/** Только ответ текущего запроса может попасть на экран. */
export function useQuery<T>(request: Request<T>): QueryResult<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T>>()
  useEffect(() => {
    const controller = new AbortController()
    request(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ request, data })
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setResult({ request, error })
      },
    )
    return () => controller.abort()
  }, [request, attempt])
  function retry() {
    setResult(undefined)
    setAttempt((value) => value + 1)
  }
  return { result: result?.request === request ? result : undefined, retry }
}
