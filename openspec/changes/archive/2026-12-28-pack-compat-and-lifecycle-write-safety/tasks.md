# Tasks

## 1. Pack compatibility and lifecycle write safety

- [x] 1.1 Add RED tests across `tests/lib/case/pack-id.spec.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, and `tests/lib/run/failure-rerun.e2e.ts` for unpinned `pack_accept`, `describeAgentPack` formatting, terminal `accept-pack` refusal (CLI + HTTP 400), zero-write `bsim status`, `v14`-only `migrate-case` manual refresh, and `<9` `rerun` template skipping
- [x] 1.2 Implement `PackAcceptRecord.name?` (`src/lib/state.ts`), unpinned acceptance and formatting (`src/lib/pack-id.ts`), terminal refusal and `name` persistence (`src/lib/pack-accept.ts`), `terminal-case` HTTP mapping (`src/cockpit/routes.ts`), zero-write `bsim status` (`scripts/bsim/commands/lifecycle.ts`), `v14`-only manual refresh (`scripts/bsim/commands/migrate.ts`), and `skipTemplateFiles` (`src/lib/write.ts`, `scripts/bsim/commands/rerun.ts`)
- [x] 1.3 Run targeted Vitest suites, falsifier, `pnpm build:pack`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify:closeout`

## 2. Sighting

- [x] 2.1 Real entry: run `bsim status`, `bsim accept-pack`, `bsim migrate-case`, and `bsim rerun` against isolated temp bundles in tests
- [x] 2.2 Falsifier: temporarily revert `acceptedMatches` check order in `pack-id.ts`; `pack-id.spec.ts` exited 1 (`FALSIFIER_EXIT=1`); restored

## Delivery Record

- 外部行为: Unpinned cases recognize matching `pack_accept` (recording `name`, refusing retries with exit 2); `closed`/`superseded` cases refuse `accept-pack` (CLI exit 2 and HTTP 400 `terminal-case`); `bsim status` skips `.bsim.lock`/`CURRENT.md` writes on terminal, drifted, unpinned, or out-of-range cases and checks manual drift only on active `v14`; `bsim migrate-case` preserves source manuals on `<14`; `bsim rerun` skips `assessment/DECISION.template.json` on `<9`.
- 影响面: `_backlog/issues/2026-12-28-lifecycle-write-safety-and-compat-guards.md`, `openspec/specs/run/gates/spec.md`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/src/lib/pack-id.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/write.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/case/pack-id.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / persistence / CLI exit / route error mapping
- 选层理由: unit and in-process/CLI E2E tests catch pack comparison, file-write side effects, and HTTP status mapping directly
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm exec vitest run tests/lib/case/pack-id.spec.ts tests/lib/case/compat.e2e.ts tests/lib/cockpit/routes-adversarial.spec.ts tests/lib/run/failure-rerun.e2e.ts tests/cli/commands-errors.spec.ts tests/contracts/spec-trace.spec.ts`, falsifier on `pack-id.ts` (`FALSIFIER_EXIT=1`), `pnpm typecheck`, `pnpm openspec:check`, `pnpm verify:closeout` (exit 0: `verify --strict-warnings` 32/32 `runtime/reports/verify/2026-12-28T04-09-44-846Z.json`, `test:spec` 198/198 / 1996 cases, `test:e2e` 77/77 / 718 cases, `test:checks` 126/126 / 1087 cases, `test:client:whole` 7/7, `test:page` PASS `runtime/e2e/dom/report.json`).
- 证据坐标: `tests/lib/case/pack-id.spec.ts`, `tests/lib/case/compat.e2e.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/run/failure-rerun.e2e.ts`
- 先红检查: RED confirmed 6/6 failures across `pack-id.spec.ts` (1), `compat.e2e.ts` (3), `routes-adversarial.spec.ts` (1), and `failure-rerun.e2e.ts` (1 after importing `mutateState`); falsifier reverting `pack-id.ts` `acceptedMatches` exited 1 (`FALSIFIER_EXIT=1`).
- 未执行的检查: none
- 删除项: removed unconditional `CURRENT.md` locking/writes in `bsim status` and unconditional `<14` manual/template overwrites in `migrate-case` and `rerun`

## Deviation Register

- none: all changes follow the Wave 2 plan; `bsim import` `0o644` invariant preserved per `round1-untrusted-input-containment.e2e.ts`.
