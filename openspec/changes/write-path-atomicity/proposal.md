# Proposal: write-path-atomicity

## Why

After `cockpit-contract-truth` locked `_run-settings.json` and `state-truthful-types` tightened runtime state types, four concurrent/atomicity write-path gaps remain in Issue 1 (`2026-12-27-shape-runtime-contracts`, change 3/4):

1. `setup.json` read-modify-write (`scripts/bsim/env.ts`) and rollback (`scripts/bsim/commands/uninstall.ts`) run without a lock, allowing concurrent writers to drop profiles; `uninstall.ts` rollback uses raw `fs.writeFileSync`.
2. `assertContainedInbox()` (`src/lib/ingest.ts`) skips `validateIngestManifestShape()`; `_inbox-*` file writes (`raw/*`, `extracted/*`, `BP.md`, `manifest.json`) and host `view-sessions`/`reset-sessions` mark writes (`src/host/workspace.ts`) use non-atomic `writeKernelFile`.
3. `appendPresentReceipt` / `appendAskReceipt` (via `appendPrivateReceipt` in `src/lib/present-receipt.ts`) and `recordPresentEvent` (`src/host/receipts.ts`) do not acquire `withLock(runDir)`, creating a race against `bsim rerun`'s prepare → truncate → invalidation-marker commit window.
4. `retry-breaker.ts` fingerprints `state.json` with `mtimeMs`, which can both miss same-tick same-size updates and falsely reset a tripped breaker on metadata-only touches.

## 可观察断言

- 入口: `writeSetup` / `removeSetup` / `bsim uninstall`, `bsim ingest` / `assertContainedInbox`, `markHostViewSession` / `markHostResetSession`, `appendPresentReceipt` / `appendAskReceipt` / `bsim rerun`, and `installRetryCircuitBreaker`
- 看到: Concurrent `setup.json` writers preserve every profile; malformed inbox manifests fail closed with `invalid_inbox`; inbox and session-mark writes commit via same-directory temp file + rename without partial residue; receipt appends serialize under `<runDir>/.bsim.lock` against `bsim rerun` with zero same-process deadlock; `retry-breaker` fingerprints `state.json` by SHA-256 content hash without `mtimeMs`
- 反例: Holding `.setup.lock` loses a profile if unlocked; passing malformed `manifest.json` passes `assertContainedInbox` without `validateIngestManifestShape`; failing `renameSync` corrupts prior marks or leaves `_inbox-*`/`.tmp` residue; holding `.bsim.lock` lets unlocked receipt appends slip through; touching `mtimeMs` falsely resets the breaker

## What Changes

- Add `setupLockPath`, `withSetupLock`, and `writeSetupFileAtomic` in `packages/bizsim-pack/src/lib/setup-record.ts` reusing `withFileLock` from `src/lib/state.ts`; route `env.ts` (`writeSetup`, `removeSetup`) and `commands/uninstall.ts` rollback through them.
- Add `writeKernelFileAtomic` in `packages/bizsim-pack/src/lib/case-ops.ts`; route all 7 `ingest.ts` file writes through it inside a dot-prefixed staging directory renamed atomically into `_inbox-<id>`; route `view-sessions` and `reset-sessions` writes in `src/host/workspace.ts` through it.
- Call `validateIngestManifestShape()` in `assertContainedInbox()` (`src/lib/ingest.ts`), failing closed with `invalid_inbox` on schema errors.
- Wrap `appendPrivateReceipt` (`src/lib/present-receipt.ts`, shared by `appendPresentReceipt` and `appendAskReceipt`) and `recordPresentEvent` (`src/host/receipts.ts`) in `withLock(runDir)` so they serialize strictly with `bsim rerun`.
- Replace `st.mtimeMs` in `fingerprintStateFile()` (`src/host/retry-breaker.ts`) with a SHA-256 content hash of `state.json` bytes (falling back to `${st.ino}:${st.size}:unreadable` on non-ENOENT read errors).
- Add reproducible fault-injection and cross-process race tests in `tests/lib/run/write-path-atomicity.spec.ts` with `tests/fixtures/setup-lock-holder.ts` and `tests/fixtures/rerun-lock-holder.ts`.
- 明确不做：不重复修改 `_run-settings.json` 锁（已在 `cockpit-contract-truth` 完成）；不新造第二套 lock 原语；不动 `<v7` 分支、`isSupportedSchemaVersion`、`v7..v14` 读兼容、`openspec/changes/state-truthful-types/` 或 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/lifecycle`: atomic staging/file writes for `_inbox-*`, `validateIngestManifestShape()` enforcement in `assertContainedInbox()`, locked atomic `setup.json` persistence, and atomic `view-sessions` / `reset-sessions` marks.
- `run/protocol`: receipt appends serialized under `<runDir>/.bsim.lock` against `bsim rerun`, and content-hash `retry-breaker` state fingerprinting without `mtimeMs`.

## Impact

- Owner files:
  - `packages/bizsim-pack/src/lib/setup-record.ts`
  - `packages/bizsim-pack/scripts/bsim/env.ts`
  - `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`
  - `packages/bizsim-pack/src/lib/case-ops.ts`
  - `packages/bizsim-pack/src/lib/ingest.ts`
  - `packages/bizsim-pack/src/host/workspace.ts`
  - `packages/bizsim-pack/src/lib/present-receipt.ts`
  - `packages/bizsim-pack/src/host/receipts.ts`
  - `packages/bizsim-pack/src/host/retry-breaker.ts`
  - `tests/fixtures/setup-lock-holder.ts`
  - `tests/fixtures/rerun-lock-holder.ts`
  - `tests/lib/run/write-path-atomicity.spec.ts`
- Compatibility: `v7..v14` read/write compatibility preserved (`R-028`); portable `node:path` operations only; no new runtime dependencies.
- Acceptance: all fault-injection / cross-process race tests green alongside existing targeted suites, `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-27-shape-runtime-contracts`
- change_count: 4
- this_change: 3/4
- carried_issues: none
- why_this_many: 4 distinct contract faces exceed a single change's <=2 capability / <=4 requirement envelope (`cockpit-contract-truth`, `state-truthful-types`, `write-path-atomicity`, `shell-touch-seam`).
- not_split_because: All 4 write-path guards (`setup.json` lock, inbox/mark atomicity + manifest shape, rerun/receipt lock serialization, retry-breaker content hash) belong to the single runtime write-path atomicity & race-freedom contract across `run/lifecycle` and `run/protocol`.
- landing_order: cockpit-contract-truth → state-truthful-types → write-path-atomicity → shell-touch-seam

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/setup-record.ts`, `ingest.ts`, `present-receipt.ts`, `src/host/workspace.ts`, `src/host/retry-breaker.ts`
- seam: state
- bounded question: Do all remaining non-settings runtime write paths serialize via existing lock primitives, commit atomically without partial residue, fail closed on malformed inbox manifests, and fingerprint `state.json` deterministically without `mtimeMs`?
- adjacent contracts: `_run-settings.json` workspace lock (`cockpit-contract-truth`, untouched), `state.json` sole writer (`run/protocol`), `bsim rerun` rollback (`run/lifecycle`), `v7..v14` compat (`R-028`)
- evidence seam: `tests/lib/run/write-path-atomicity.spec.ts` + targeted existing vitest suites
- not in scope: `_run-settings.json` locking, `shell-touch-seam`, `<v7` branches, `isSupportedSchemaVersion`, `vendor/dsh/`, `docs/reference/spec-trace.md` (deferred to archive)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/setup-record.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`
- discovery entry: `writeSetup`, `removeSetup`, `ingestToInbox`, `assertContainedInbox`, `markHostViewSession`, `markHostResetSession`, `appendPresentReceipt`, `appendAskReceipt`, `installRetryCircuitBreaker`
- earliest capture layer: `tests/lib/run/write-path-atomicity.spec.ts` (unit + cross-process lock race tests)
