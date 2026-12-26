# Tasks

## 1. Wire characterization and shared DTO single source

- [x] 1.1 Add `tests/lib/cockpit/projection-wire-contract.spec.ts` (`.spec.ts`) that snapshots the legal wire JSON of `buildProjection` (with and without `breaker`), `buildProcessDetail`, `buildStudioDetail`, no-run and a settings/cases route answer before touching any producer.
- [x] 1.2 Move the wire DTO declarations for projection/process/studio/cases/run-settings into `packages/bizsim-pack/src/shared/contracts.ts`; client `contract/types.ts` imports/re-exports them; fix `ProcessGateEntry.last`, ghost `ProcessDetail.conditions`, `StudioBasisItem.route`, nullable confidence.
- [x] 1.3 Move `breaker` into `buildProjection()` (explicit options; absent-breaker JSON unchanged) and pin `RunProjection` assignable to shared `ProjectionData` with a compile-time assertion.
- [x] 1.4 Delete the four handwritten mappers in `tests/contracts/cockpit-surface-parity.spec.ts` and feed real payloads (update other mapper mirrors only where the types force it).

## 2. Client JSON narrowing and `?detail` validation

- [x] 2.1 Add the zero-dependency `src/client/contract/wire.ts` helper and route every `response.json() as T` in `src/client/**` through it; positive + malformed-shape negative tests (existing error path, no unhandled rejection).
- [x] 2.2 Reject unknown `detail` with `400 {code: 'invalid-detail'}` in `src/cockpit/routes.ts`; remove the redundant `isRecord(payload) ? payload : {}` cases fallback (keep the BUG-1208 post-body rejection); add route tests.
- [x] 2.3 Update `packages/bizsim-pack/src/client/README.md` and `tests/contracts/README.md` maps; add the new `cockpit/projection` requirement proof row to `docs/reference/spec-trace.md`.

## 3. `_run-settings` single type and workspace lock

- [x] 3.1 Add the workspace-level settings lock beside `_run-settings.json` wrapping read→merge→normalize→tmp→rename; test two concurrent writers keep both updates and that the lock is not the run lock.
- [x] 3.2 Collapse to one `RunSettings` type (shared declaration imported by the host/lib and client); delete the zero-caller `RunSettingsDto`.

## 4. `ValidatedBrief` single parser

- [x] 4.1 Introduce `ValidatedBrief` and one parser in `src/lib/brief-core.ts`; `readBrief`/`validateBrief` delegate to it; legacy `dissent`/`criterion`/integer `ask.recommended` normalise in memory only; add positive/negative tests and keep `v7..v14` replay green.
- [x] 4.2 Remove only the `Record<string, unknown>` filtering that the typed parser makes redundant across `brief-*` / `src/shared/executive-brief-export.ts`; keep validation messages identical.

## 5. Sighting

- [x] 5.1 Real entry: open `GET /bizsim/projection?detail=bogus` and a cockpit read surface; record the 400 code and that legal projection/process/studio payloads still render.
- [x] 5.2 Falsifier: restore a `response.json() as T` cast or drop a shared `breaker` producer; the wire-narrowing negative test / compile-time assertion must go red; restore it.

## Delivery Record

- 外部行为: One shared DTO declaration set backs the host projection/process/studio/cases payloads and the client readers; the `breaker` snapshot is produced by `buildProjection()`; every client `response.json() as T` is narrowed by one zero-dependency helper and malformed shapes reach the existing error path; `?detail=bogus` answers 400 `invalid-detail`; `writeRunSettings()` serialises its whole read→merge→normalize→tmp→rename under a workspace-level lock beside `_run-settings.json`; `ValidatedBrief` is the one brief parser (legacy aliases normalize in memory only). Legal wire JSON is unchanged.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/cockpit`, `packages/bizsim-pack/src/client`, `packages/bizsim-pack/src/lib`, `packages/bizsim-pack/src/client/README.md`, `tests/contracts`, `tests/lib`, `tests/cli`, `tests/fixtures`, `tests/README.md`, `docs/reference/spec-trace.md`, `openspec/changes/cockpit-contract-truth`, `_backlog/issues/2026-12-27-shape-runtime-contracts.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: host↔client DTO drift / compile-time assignability, malformed HTTP JSON slipping past the client, settings lost-update, brief legacy-alias read compatibility/digest drift, route detail-validation regression.
- 选层理由: real host producers and client contract modules run in-process (`projection-wire-contract.spec.ts`, `cockpit-wire-narrowing.spec.ts`, `routes-contract-hardening.spec.ts`, `brief-parser.spec.ts`); the client consumer paths need the real mounted DSH client (`test:client:whole`); the workspace lock needs a second process (`tests/cli/concurrency.e2e.ts`). A browser probe cannot see the type-level assertion or the wire snapshot, so the in-process suites are the lowest seam.
- 台阶: n/a
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm lint` (PASS); `pnpm build:pack` (PASS); `pnpm verify:closeout` (exit 0: `verify --strict-warnings` all gates PASS + full `pnpm test` 388 files, 3682/3682 PASS — checks 120, spec 193, e2e 74, entry 1); `pnpm test:client:whole` (7 files, 55/55 PASS); `pnpm openspec:check` (PASS); `pnpm verify:fast` (30 gates, PASS; skips pack-artifact/pack-install); targeted vitest for the changed suites (wire snapshot, wire narrowing, brief parser, cockpit studio/parity/documents/store/settings, run-settings, routes) PASS.
- 证据坐标: `tests/lib/cockpit/projection-wire-contract.spec.ts`, `tests/fixtures/cockpit/projection-wire-snapshot.json`, `tests/contracts/cockpit-wire-narrowing.spec.ts`, `tests/lib/cockpit/routes-contract-hardening.spec.ts`, `tests/cli/concurrency.e2e.ts`, `tests/lib/gates/brief-parser.spec.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`, `docs/reference/spec-trace.md`, `runtime/reports/verify/2026-12-26T18-26-25-881Z.json`.
- 先红检查: `tests/lib/cockpit/projection-wire-contract.spec.ts` failed before the producer change (`buildProjection must emit the breaker snapshot itself`); the wire snapshot was recorded before the producer edit and matches after it (only `<TIMESTAMP>`/`<HEX>`/`<WORKSPACE>` normalisation). New positive/negative cases for `invalid-detail`, client narrowing and the settings lock are the new-behaviour RED baselines they replace.
- 未执行的检查: `pnpm test:mutants` (release settlement); `pnpm test:page` / `pnpm test:page:dsh` (no layout/geometry change); no live model run. All required closeout lanes (full `pnpm test` incl. spec/e2e/checks/entry, `pnpm verify`) ran via `pnpm verify:closeout`.
- 删除项: removed the duplicated client DTO declarations (`ProcessDetail`, `Process*`, `Studio*`, `CaseRunRow`, `CaseWorkspaceGroupRow`, `RunSettings`) in favour of the shared set; deleted zero-caller `RunSettingsDto`; deleted the ghost `ProcessDetail.conditions` read; deleted the four handwritten parity mappers; replaced the 12 `response.json() as T` casts; removed `routes.ts`'s redundant `isRecord(payload) ? payload : {}` fallback; dropped the silent unknown-`detail` fallback.

## Deviation Register

- deviation: the `Record<string, unknown>` sweep is limited to the `DecisionBrief`/`ValidatedBrief` declaration and parser view; validation-boundary readers (arbitrary JSON shapes) and `executive-brief-export`'s sanitized `foldRecord` records keep their runtime `isRecord` guards because the parser has not proven those shapes — removing them would lose fail-closed validation. `brief-crosscheck` keeps its defensive filters for the same reason.
- deviation: `docs/reference/spec-trace.md` carries the new `cockpit/projection` proof row before the archive merges that requirement, so `tests/contracts/spec-trace.spec.ts` is the single expected red until archive; this follows the prior ADDED-requirement changes.
- deviation: the work also splits the run-lock loop into an exported `withFileLock` (module-surface pin updated) so the workspace settings lock reuses the same synchronous primitive instead of copying it.
