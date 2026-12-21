import assert from 'node:assert/strict'

/**
 * Executable Guard Contract Harness (`docs/engineering/testing.md`).
 *
 * Encodes the six canonical cells of the Guard Decision Table (`missing`,
 * `malformed`, `staleIdentity`, `freshIdentity`, `sameSession` + `crossSession`,
 * `retryAfterFailure`) plus optional governance cells (`symlink`, `unreadable`)
 * as deterministic in-process tests so guards are falsified directly instead of
 * via Markdown checklists.
 */

export interface GuardContractCell<TCtx> {
  readonly name?: string
  readonly setup: () => TCtx | Promise<TCtx>
  readonly act: (ctx: TCtx) => unknown
  /** Optional world snapshot taken before `act` and compared for equality after a refusal. */
  readonly snapshot?: (ctx: TCtx) => unknown
  /** Expected contract behavior. Set `expectThrow: true` only when throwing is the guard's refusal contract. */
  readonly expectThrow?: boolean
  readonly assert: (result: unknown, ctx: TCtx) => void | Promise<void>
  readonly cleanup?: (ctx: TCtx) => void | Promise<void>
}

export interface GuardContractSpec<
  TMissing = unknown,
  TMalformed = unknown,
  TStale = unknown,
  TFresh = unknown,
  TSame = unknown,
  TCross = unknown,
  TRetry = unknown,
  TSymlink = unknown,
  TUnreadable = unknown,
> {
  readonly guardName: string
  readonly missing: GuardContractCell<TMissing>
  readonly malformed: GuardContractCell<TMalformed>
  readonly staleIdentity: GuardContractCell<TStale>
  readonly freshIdentity: GuardContractCell<TFresh>
  readonly sameAndCrossSession: {
    readonly sameSession: GuardContractCell<TSame>
    readonly crossSession: GuardContractCell<TCross>
  }
  readonly retryAfterFailure: GuardContractCell<TRetry>
  readonly symlink?: GuardContractCell<TSymlink>
  readonly unreadable?: GuardContractCell<TUnreadable>
}

async function runCell<TCtx>(guardName: string, cellId: string, cell: GuardContractCell<TCtx>): Promise<void> {
  const label = cell.name ? `${guardName} [${cellId}: ${cell.name}]` : `${guardName} [${cellId}]`
  const ctx = await cell.setup()
  try {
    const before = cell.snapshot ? await cell.snapshot(ctx) : undefined
    let caught: unknown
    let threw = false
    let value: unknown
    try {
      value = await cell.act(ctx)
    } catch (error) {
      threw = true
      caught = error
    }
    if (cell.expectThrow) {
      assert.equal(threw, true, `${label}: expected guard to throw, but it returned ${JSON.stringify(value)}`)
      await cell.assert(caught, ctx)
    } else {
      assert.equal(
        threw,
        false,
        `${label}: guard must stay total (no throw), threw ${caught instanceof Error ? caught.message : String(caught)}`,
      )
      await cell.assert(value, ctx)
    }
    if (cell.snapshot) {
      const after = await cell.snapshot(ctx)
      assert.deepEqual(after, before, `${label}: guard must leave snapshot unchanged`)
    }
  } finally {
    if (cell.cleanup) await cell.cleanup(ctx)
  }
}

export async function assertGuardContract<
  TMissing = unknown,
  TMalformed = unknown,
  TStale = unknown,
  TFresh = unknown,
  TSame = unknown,
  TCross = unknown,
  TRetry = unknown,
  TSymlink = unknown,
  TUnreadable = unknown,
>(
  spec: GuardContractSpec<TMissing, TMalformed, TStale, TFresh, TSame, TCross, TRetry, TSymlink, TUnreadable>,
): Promise<void> {
  const entries: Array<[string, GuardContractCell<unknown>]> = [
    ['missing', spec.missing as GuardContractCell<unknown>],
    ['malformed', spec.malformed as GuardContractCell<unknown>],
    ['staleIdentity', spec.staleIdentity as GuardContractCell<unknown>],
    ['freshIdentity', spec.freshIdentity as GuardContractCell<unknown>],
    ['sameAndCrossSession.sameSession', spec.sameAndCrossSession.sameSession as GuardContractCell<unknown>],
    ['sameAndCrossSession.crossSession', spec.sameAndCrossSession.crossSession as GuardContractCell<unknown>],
    ['retryAfterFailure', spec.retryAfterFailure as GuardContractCell<unknown>],
  ]
  if (spec.symlink) entries.push(['symlink', spec.symlink as GuardContractCell<unknown>])
  if (spec.unreadable) entries.push(['unreadable', spec.unreadable as GuardContractCell<unknown>])

  const failures: string[] = []
  for (const [cellId, cell] of entries) {
    try {
      await runCell(spec.guardName, cellId, cell)
    } catch (error) {
      const prefix = cell.name ? `${spec.guardName} [${cellId}: ${cell.name}]` : `${spec.guardName} [${cellId}]`
      const detail = error instanceof Error ? error.message : String(error)
      failures.push(detail.startsWith(prefix) ? detail : `${prefix}: ${detail}`)
    }
  }
  assert.equal(
    failures.length,
    0,
    `Guard contract failed for ${spec.guardName} (${failures.length} cell(s)):\n- ${failures.join('\n- ')}`,
  )
}
