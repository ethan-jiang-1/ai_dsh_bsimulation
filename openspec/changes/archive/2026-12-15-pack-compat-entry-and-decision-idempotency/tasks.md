# Tasks

## 1. Red tests first (TDD)

- [x] 1.1 Write failing CLI e2e test `tests/cli/pack-compat-fallback.e2e.ts` proving same-schema `0.6.1 -> 0.6.5` drift blocks `decide`/`advance` while `status`/`accept-pack`/`migrate-case` succeed via installed pack fallback
- [x] 1.2 Write failing unit spec `tests/lib/run/decision-idempotency.spec.ts` proving `--call-id` idempotency, conflict/malformed refusal, machine-first shadowing protection, and `RunPhase`/`RunStatus` parity with `state.ts`

## 2. Implementation & Docs

- [x] 2.1 Update `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` allowlist fallback for `accept-pack`, `migrate-case`, and `status` while preserving bare `--which` and unaccepted write refusal
- [x] 2.2 Implement `callId` validation and machine-first idempotency in `packages/bizsim-pack/src/lib/ledger.ts` and `--call-id` flag in `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`
- [x] 2.3 Align `RUN_PHASES`/`RunPhase` and `RUN_STATUSES`/`RunStatus` in `packages/bizsim-pack/src/shared/contracts.ts` with `packages/bizsim-pack/src/lib/state.ts`
- [x] 2.4 Update `tests/lib/README.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/bin/bsim.mjs`, and verify all tests and gates pass (`pnpm build:pack && pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test`)

## 3. Sighting

- [x] 3.1 Real entry: operator runs `./bin/bsim status <case>`, `./bin/bsim accept-pack <case>`, `./bin/bsim migrate-case <case> <dst>`, and `bsim decide <case> --call-id <id>` in isolated temp `DSH_HOME` (`tests/cli/pack-compat-fallback.e2e.ts`, `tests/lib/run/decision-idempotency.spec.ts`)
- [x] 3.2 Falsifier: prior to production edits, `tests/cli/pack-compat-fallback.e2e.ts` exited 127 on `./bin/bsim status` under `0.6.1 -> 0.6.5` drift and `tests/lib/run/decision-idempotency.spec.ts` failed on `RUN_PHASES` undefined, duplicate `DEC-002` row creation, and unknown `--call-id` exit 2

## Delivery Record

- 外部行为: Same-schema drifted cases allowlist only `./bin/bsim status`, `./bin/bsim accept-pack`, and `./bin/bsim migrate-case` to fall back to the installed `$DSH_HOME` pack while keeping `decide`/`advance`/`--which` exit-127 refused; `bsim decide --call-id <id>` deduplicates retries idempotently when `(type, option, candidate/candidates)` match and fails closed on conflicts or malformed IDs; `RUN_PHASES`/`RunPhase` and `RUN_STATUSES`/`RunStatus` in `shared/contracts.ts` align 1:1 with `state.ts`.
- 影响面: `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/bin/bsim.mjs`, `tests/cli/pack-compat-fallback.e2e.ts`, `tests/lib/run/decision-idempotency.spec.ts`, `tests/lib/README.md`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: CLI exit, persistence, schema
- 选层理由: `tests/cli/pack-compat-fallback.e2e.ts` spawns the real case-local `bin/bsim.mjs` resolver against an isolated `$DSH_HOME/profiles/*` tree (in-process `.spec.ts` cannot exercise subprocess exit 127 resolution); `tests/lib/run/decision-idempotency.spec.ts` tests `appendDecision`, CLI flag dispatch, and shared enum parity in milliseconds in-process.
- 台阶: 2 (行为 spec)
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm test` (312 files, 2946 tests passed), `pnpm verify --strict-warnings`
- 证据坐标: `tests/cli/pack-compat-fallback.e2e.ts` :: `case-local bin/bsim.mjs allows status, accept-pack, and migrate-case on same-schema drift while blocking unaccepted writes`; `tests/lib/run/decision-idempotency.spec.ts` :: `appendDecision deduplicates identical call_id retries idempotently and rejects conflicts or spoofing`, `bsim decide --call-id exposes idempotent CLI retries without duplicating DEC rows`, `shared RunPhase/RunStatus enums align exactly with state.ts PHASES/STATUSES`
- 先红检查: confirmed RED before implementation — `pack-compat-fallback.e2e.ts` failed exit 127 on `./bin/bsim status` under `0.6.1 -> 0.6.5` drift; `decision-idempotency.spec.ts` failed on undefined `RUN_PHASES`, duplicate `DEC-002` insertion on matching `callId`, and exit 2 unknown flag `--call-id`
- 未执行的检查: none (full keyless L0/L3 test suite and full strict verification gates including `pack-artifact` and `pack-install` executed)

## Deviation Register

- scope: refactored `appendDecision`'s `withLock` callback in `packages/bizsim-pack/src/lib/ledger.ts` into module-private helpers (`assertCandidateDir`, `resolveSelectionCandidate`, `assertAdoptionGuardsReady`, `resolveDispositionCommitCandidate`) to stay under the cyclomatic complexity ceiling (<= 40), and synced `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/bin/bsim.mjs` + `tests/lib/README.md` (`run/decision-idempotency`) to satisfy `snapshot-scenarios.e2e.ts` and `doc-structure.spec.ts`.
