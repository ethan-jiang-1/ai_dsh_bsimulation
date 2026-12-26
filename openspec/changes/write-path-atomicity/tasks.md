# Tasks

## 1. Write-path atomicity and locking

- [x] 1.1 Add failing fault-injection and cross-process race tests in `tests/lib/run/write-path-atomicity.e2e.ts` with `tests/fixtures/setup-lock-holder.ts` and `tests/fixtures/rerun-lock-holder.ts` (RED verified: 6 failed / 1 passed; renamed `.spec.ts` -> `.e2e.ts` for lane grammar because it spawns child processes)
- [x] 1.2 Add `setupLockPath`, `withSetupLock`, and `writeSetupFileAtomic` in `packages/bizsim-pack/src/lib/setup-record.ts`; wire `scripts/bsim/env.ts` (`writeSetup`, `removeSetup`) and `scripts/bsim/commands/uninstall.ts` rollback
- [x] 1.3 Add `writeKernelFileAtomic` in `packages/bizsim-pack/src/lib/case-ops.ts`; wire all 7 `src/lib/ingest.ts` writes inside atomic dot-prefixed staging dir + `renameKernelPath`, call `validateIngestManifestShape()` in `assertContainedInbox()`, and wire `view-sessions`/`reset-sessions` in `src/host/workspace.ts`
- [x] 1.4 Wrap `appendPrivateReceipt` (`src/lib/present-receipt.ts`, covering `appendPresentReceipt` and `appendAskReceipt`) and `recordPresentEvent` (`src/host/receipts.ts`) in re-entrant `withLock(runDir)`
- [x] 1.5 Replace `st.mtimeMs` in `fingerprintStateFile()` (`src/host/retry-breaker.ts`) with SHA-256 content hash of `state.json` bytes
- [x] 1.6 Author `proposal.md`, `design.md` (with Guard Decision Table), and spec deltas under `openspec/changes/write-path-atomicity/specs/{run/lifecycle,run/protocol}/spec.md`

## 2. Sighting & Verification

- [x] 2.1 Real entry: `writeSetup`/`removeSetup`/`uninstall`, `ingestToInbox`/`assertContainedInbox`, `markHostViewSession`/`markHostResetSession`, `appendPresentReceipt`/`appendAskReceipt`/`bsim rerun`, and `installRetryCircuitBreaker` verified directly via `tests/lib/run/write-path-atomicity.e2e.ts` and targeted suites
- [x] 2.2 Falsifier: RED run prior to edits failed 6/7 assertions across concurrent `writeSetup`, malformed manifest shape, non-atomic inbox/mark writes, unlocked receipt appends against `.bsim.lock`, and `mtimeMs`-only breaker reset; GREEN run passed 20 files / 233 tests
- [ ] Final verification & archive on master

## Delivery Record

- 外部行为: `setup.json` 写/删/回滚经 `.setup.lock` 串行且原子替换；`assertContainedInbox()` 拒绝畸形 `manifest.json`（`invalid_inbox`）；`_inbox-*` 文件与目录及 `view-sessions`/`reset-sessions` 标记改为同目录 tmp+rename 原子提交；`present`/`ask` 回执追加与 `bsim rerun` 共用 `<runDir>/.bsim.lock` 串行且无死锁；`retry-breaker` 以 `state.json` 内容 SHA-256 指纹替代 `mtimeMs`。
- 影响面: `_backlog/issues/2026-12-27-shape-runtime-contracts.md`, `checks/gates/document-only.ts`, `packages/bizsim-pack/src/lib/setup-record.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/receipts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `tests/checks/gates/document-only.test.ts`, `tests/fixtures/setup-lock-holder.ts`, `tests/fixtures/rerun-lock-holder.ts`, `tests/lib/README.md`, `tests/lib/run/write-path-atomicity.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: persistence / concurrency race / schema validation / breaker determinism
- 选层理由: cross-process lock holders and direct in-process `fs.renameSync` / `fs.utimesSync` fault injection observe exact lock blocking, temp cleanup, and byte-level preservation deterministically without slow GUI boot
- 台阶: 2 (in-process + cross-process deterministic suites)
- 实际跑了什么: `pnpm build:pack` (PASS); `pnpm typecheck` (PASS); `pnpm lint` (PASS); `./node_modules/.bin/openspec validate write-path-atomicity --strict` (valid); `pnpm exec vitest run` over 20 targeted `test:spec`/`test:e2e` suites including `write-path-atomicity.spec.ts`, `env.spec.ts`, `uninstall.e2e.ts`, `setup.e2e.ts`, `concurrency.e2e.ts`, `ingest-init.spec.ts`, `failure-rerun.e2e.ts`, `human-ask-receipts-v14.e2e.ts`, `round2-rerun-transaction.spec.ts`, `ingest.spec.ts`, `present-receipt.spec.ts`, `host-receipt.spec.ts`, `ask-receipts.spec.ts`, `host-workspace.spec.ts`, `host-workspace-edge-paths.spec.ts`, `host-reanchor-and-breaker.spec.ts`, `retry-breaker-edge-paths.spec.ts`, `defensive-coverage.spec.ts`, `module-surface.spec.ts`, `spec-trace.spec.ts` (20 passed / 233 passed); `pnpm verify:fast` (PASS: 30 gates; skipped `pack-artifact`, `pack-install`)
- 证据坐标: `tests/lib/run/write-path-atomicity.e2e.ts`
- 先红检查: `pnpm exec vitest run tests/lib/run/write-path-atomicity.spec.ts` → 6 failed | 1 passed (exact root causes captured before production edits)
- 未执行的检查: `pnpm test:mutants`, full `pnpm test` (deferred to master closeout/archive)
- 删除项: removed unlocked raw `fs.writeFileSync` rollback in `scripts/bsim/commands/uninstall.ts` and duplicate `writeSetupRegistry` tmp/rename logic in `scripts/bsim/env.ts`; removed `st.mtimeMs` from `retry-breaker.ts`
- 归属文件: `_backlog/issues/2026-12-27-shape-runtime-contracts.md`, `checks/gates/document-only.ts`, `packages/bizsim-pack/src/lib/setup-record.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `packages/bizsim-pack/src/lib/ingest.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/receipts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `tests/checks/gates/document-only.test.ts`, `tests/fixtures/setup-lock-holder.ts`, `tests/fixtures/rerun-lock-holder.ts`, `tests/lib/README.md`, `tests/lib/run/write-path-atomicity.e2e.ts`

## Deviation Register

- Deferred `docs/reference/spec-trace.md` ADDED rows until archive on `master` (per cherry-pick isolation; `tests/contracts/spec-trace.spec.ts` only checks active `openspec/specs/`). Exact rows to add on archive:
  - `| run/lifecycle | Setup registry and host session marks persist atomically under locks | \`tests/lib/run/write-path-atomicity.e2e.ts\` :: writeSetup serializes concurrent cross-process writers under the setup lock without losing profiles |`
  - `| run/protocol | Receipt appends serialize under the case lock against rerun invalidation | \`tests/lib/run/write-path-atomicity.e2e.ts\` :: present and ask receipt appends serialize under the case lock against concurrent rerun invalidation |`
  - `| run/protocol | Retry circuit breaker fingerprints case state by content rather than mtime | \`tests/lib/run/write-path-atomicity.e2e.ts\` :: retry-breaker fingerprints state.json by content hash rather than mtimeMs |`
