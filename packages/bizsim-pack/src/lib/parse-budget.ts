/** Options for a shared untrusted-parser byte and step budget. */
export interface ParseBudgetOptions {
  readonly maxOutputBytes?: number | undefined
  readonly maxSteps?: number | undefined
  readonly errorMessage: string
  readonly errorCode?: string | undefined
}

/** Stateful fail-closed budget shared across loops inside one untrusted parse. */
export interface ParseBudget {
  readonly usedOutput: number
  readonly usedSteps: number
  chargeOutput(bytes: number): void
  chargeSteps(steps?: number): void
  remainingOutput(): number
}

function makeBudgetError(message: string, code?: string): Error {
  const error = new Error(message)
  return code ? Object.assign(error, { code }) : error
}

/**
 * Create a fail-closed cumulative byte/step budget for zero-dependency parsers.
 * Rejects non-finite or negative charges and any total exceeding its ceiling.
 */
export function createParseBudget(options: ParseBudgetOptions): ParseBudget {
  const maxOutput = options.maxOutputBytes ?? Infinity
  const maxSteps = options.maxSteps ?? Infinity
  const fail = (): never => {
    throw makeBudgetError(options.errorMessage, options.errorCode)
  }
  if (Number.isNaN(maxOutput) || maxOutput < 0) fail()
  if (Number.isNaN(maxSteps) || maxSteps < 0) fail()
  let usedOutput = 0
  let usedSteps = 0

  return {
    get usedOutput(): number {
      return usedOutput
    },
    get usedSteps(): number {
      return usedSteps
    },
    chargeOutput(bytes: number): void {
      if (!Number.isFinite(bytes) || bytes < 0) fail()
      usedOutput += bytes
      if (usedOutput > maxOutput) fail()
    },
    chargeSteps(steps = 1): void {
      if (!Number.isFinite(steps) || steps < 0) fail()
      usedSteps += steps
      if (usedSteps > maxSteps) fail()
    },
    remainingOutput(): number {
      return Math.max(0, maxOutput - usedOutput)
    },
  }
}
