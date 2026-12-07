export interface CounterRef {
  value: number
}

export interface GuardToken {
  seq: number
  generation: number
}

export interface LatestActionContext {
  isCurrent: () => boolean
  token: GuardToken
}

export interface LatestActionResult<T> {
  stale: boolean
  timedOut: boolean
  value: T | undefined
}

export interface LatestActionController {
  isBusy: () => boolean
  cancel: () => void
  run: <T>(taskFn: (ctx: LatestActionContext) => Promise<T> | T, runOptions?: { timeoutMs?: number }) => Promise<LatestActionResult<T>>
}

export function createGeneration(): CounterRef {
  return { value: 0 }
}

export function bump(generation: CounterRef): void {
  generation.value += 1
}

export function begin(seq: CounterRef, generation: CounterRef): GuardToken {
  seq.value += 1
  return { seq: seq.value, generation: generation.value }
}

export function isCurrent(seq: CounterRef, generation: CounterRef, token: GuardToken | null): boolean {
  return token !== null
    && token.seq === seq.value
    && token.generation === generation.value
}

function makeTaggedError(message: string, code: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string }
  err.code = code
  return err
}

/**
 * Latest-wins async action controller with optional bounded timeout recovery
 * and stale-resolution/rejection suppression.
 */
export function createLatestAction(options?: { timeoutMs?: number }): LatestActionController {
  const defaultTimeoutMs = options && typeof options.timeoutMs === 'number' && options.timeoutMs > 0
    ? options.timeoutMs
    : 0
  const generation = createGeneration()
  const seq: CounterRef = { value: 0 }
  let activeTimer: ReturnType<typeof setTimeout> | null = null
  let activeCount = 0

  const clearActiveTimer = (): void => {
    if (activeTimer !== null) {
      clearTimeout(activeTimer)
      activeTimer = null
    }
  }

  return {
    isBusy: () => activeCount > 0,
    cancel: () => {
      bump(generation)
      seq.value += 1
      activeCount = 0
      clearActiveTimer()
    },
    run: <T>(
      taskFn: (ctx: LatestActionContext) => Promise<T> | T,
      runOptions?: { timeoutMs?: number },
    ): Promise<LatestActionResult<T>> => {
      const limitMs = runOptions && typeof runOptions.timeoutMs === 'number' && runOptions.timeoutMs > 0
        ? runOptions.timeoutMs
        : defaultTimeoutMs
      const token = begin(seq, generation)
      let settled = false
      clearActiveTimer()
      activeCount += 1
      const isActive = (): boolean => !settled && isCurrent(seq, generation, token)
      return new Promise<LatestActionResult<T>>((resolve, reject) => {
        const finishTimer = (): void => {
          if (isCurrent(seq, generation, token)) clearActiveTimer()
        }
        if (limitMs > 0 && typeof setTimeout === 'function') {
          activeTimer = setTimeout(() => {
            if (!isActive()) return
            settled = true
            activeTimer = null
            activeCount = 0
            bump(generation)
            reject(makeTaggedError('action timed out', 'timeout'))
          }, limitMs)
        }
        const handleResolve = (value: T): void => {
          finishTimer()
          if (!isActive()) {
            resolve({ stale: true, timedOut: false, value: undefined })
            return
          }
          settled = true
          activeCount = 0
          resolve({ stale: false, timedOut: false, value })
        }
        const handleReject = (error: unknown): void => {
          finishTimer()
          if (!isActive()) {
            resolve({ stale: true, timedOut: false, value: undefined })
            return
          }
          settled = true
          activeCount = 0
          reject(error instanceof Error ? error : new Error(String(error)))
        }
        try {
          Promise.resolve(taskFn({ isCurrent: isActive, token })).then(handleResolve, handleReject)
        } catch (syncError: unknown) {
          handleReject(syncError)
        }
      })
    },
  }
}

export function resolvePickerTimeoutMs(explicitMs: unknown): number {
  return typeof explicitMs === 'number' && Number.isFinite(explicitMs) && explicitMs > 0
    ? explicitMs
    : 0
}

/**
 * Classify a directory-picker rejection into a closed 3-way discriminator so
 * callers never misreport a timeout as an unsupported environment.
 */
export function classifyPickerError(error: unknown): 'no-picker' | 'timeout' | 'error' {
  const code = error && typeof error === 'object' && 'code' in error
    ? (error as { code?: unknown }).code
    : undefined
  if (code === 'no-picker') return 'no-picker'
  if (code === 'timeout') return 'timeout'
  return 'error'
}

export function unrefTimer(timer: unknown): void {
  if (timer && typeof timer === 'object' && 'unref' in timer && typeof (timer as { unref?: unknown }).unref === 'function') {
    ;(timer as { unref: () => void }).unref()
  }
}
