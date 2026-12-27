# Proposal: host-lifecycle-disposal-route-codes-and-state-narrowing

## Why

Audit Wave 3 found three deterministic gaps in the host plugin layer:
1. `packages/bizsim-pack/src/index.ts` assigns `admitConnection` inside `child.inject(['connection', 'connection.authentication'], ...)` without a `connectionChild.effect` cleanup, leaving a stale closure after `connection` disposal.
2. `packages/bizsim-pack/src/cockpit/routes.ts` classifies errors across four routes by matching `rawMessage` English strings with regexes because `case-create.ts`, `workspace.ts`, `pack-accept.ts`, `new-case.ts`, and `workspaceOfRequest` did not consistently attach stable `.code` values; additionally, `projection-enrichment.ts:221`, `host/workspace.ts`, and `scripts/bsim/commands/{doctor,migrate,start}.ts` contain silent `emptyCatch` blocks keeping `document-debt.baseline.json` `emptyCatch` at `59`.
3. `packages/bizsim-pack/src/lib/state.ts` exports only wide `RunState`, without reusable narrowed types/guards (`PostBasisRunState`, `ClosedRunState`, `BlockedRunState`) for downstream guards in `publish.ts` and `projection-enrichment.ts`/`brief-readiness.ts`.

## 可观察断言

- 入口: `applyHost` on Cordis `Context`, cockpit routes `/bizsim/cases/new`, `/bizsim/run-settings`, `/bizsim/intake/import`, `/bizsim/case/accept-pack`, `buildProjection`, `publishRun`, `checks/quality/document-debt.baseline.json`
- 看到: Disposing `connection` clears `admitConnection` so write routes fail closed (`401`) and recover on re-provide; routes map structured `.code` values deterministically via lookup tables; corrupt `logs/present.jsonl` lines are recorded in `projection.errors`; `emptyCatch` drops below `50` and is ratcheted downward in `document-debt.baseline.json`; narrowed state guards compile and pass unit tests.
- 反例: Removing `connectionChild.effect` cleanup causes a stale closure call after disposal; omitting `.code` causes route mapping tests to lose portable messages; raising `emptyCatch` fails `document-only` / `baseline-guard`.

## What Changes

- Wrap `admitConnection` registration in `connectionChild.effect` with disposal cleanup in `packages/bizsim-pack/src/index.ts`.
- Add `codedError(code, message)` in `packages/bizsim-pack/src/lib/value.ts` and attach stable `.code` properties (preserving exact `.message` strings) in `case-create.ts`, `workspace.ts`, `pack-accept.ts`, `new-case.ts`, and `workspaceOfRequest`.
- Replace `rawMessage` regex cascades in `newCaseRoute`, `runSettingsRoute`, `intakeImportRoute`, and `acceptPackRoute` with lookup maps keyed by `errorCodeOf(error)` while preserving public HTTP status/code contracts (`invalid-workspace`, `accept-pack-refused`).
- Report corrupt JSONL lines once per file in `projection-enrichment.ts:221`, replace 13 silent `emptyCatch` blocks across `host/workspace.ts` and `scripts/bsim/commands/{doctor,migrate,start}.ts` with observable logging/handling, and lower `checks/quality/document-debt.baseline.json` `emptyCatch` downward to the new exact count.
- Export additive `PostBasisPhase`, `PostBasisRunState`, `ClosedRunState`, `BlockedRunState`, `isPostBasisRunState`, `isClosedRunState`, and `isBlockedRunState` from `packages/bizsim-pack/src/lib/state.ts` and adopt them in `publish.ts` and `projection-enrichment.ts`.
- 明确不做：不修改 `vendor/dsh`、不改变读路由 `auth: 'anonymous'` 契约、不修改 `coverage-baseline.json`（紧随其后的 Wave 3b 零松弛收口）。

## Capabilities

### New Capabilities

- none: internal host lifecycle, route error classification, observability ratchet, and additive TS narrowing (`--no-spec`)

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/{index.ts,lib/value.ts,lib/case-create.ts,lib/workspace.ts,lib/pack-accept.ts,lib/state.ts,lib/publish.ts,cockpit/new-case.ts,cockpit/routes.ts,cockpit/projection-enrichment.ts,host/workspace.ts}`, `packages/bizsim-pack/scripts/bsim/commands/{doctor.ts,migrate.ts,start.ts}`, `checks/quality/document-debt.baseline.json`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/run/state-narrowing.spec.ts`, `tests/checks/gates/document-only.test.ts`
- Compatibility: additive `.code` properties and narrowed TS types; existing `.message` strings and HTTP response schemas preserved.
- Acceptance: `pnpm verify --strict-warnings` 32/32 PASS and targeted lifecycle/route/state/gate tests PASS.

## Decomposition

- source_issue: `2026-12-27-host-lifecycle-disposal-route-codes-and-state-narrowing`
- change_count: 1
- this_change: `host-lifecycle-disposal-route-codes-and-state-narrowing`
- carried_issues: none
- why_this_many: One `seam: protocol` change covering host disposal safety, structured internal error codes, observable catches, and additive state narrowing before Wave 3b coverage parity.
- not_split_because: All edits live inside `packages/bizsim-pack/` and directly feed the single post-Wave-3 coverage baseline closure.
- landing_order: 3

## Change Focus

- primary owner: `packages/bizsim-pack/src/`
- seam: protocol
- bounded question: Do host lifecycle disposal, route error classification, catch observability, and state guards fail closed and avoid string-regex coupling without altering public HTTP/CLI contracts?
- adjacent contracts: `docs/architecture/cockpit.md` (`auth: 'anonymous'` read routes), `checks/quality/document-debt.baseline.json`
- evidence seam: `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/run/state-narrowing.spec.ts`, `tests/checks/gates/document-only.test.ts`
- not in scope: `vendor/dsh`, `coverage-baseline.json`, `probes/e2e/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/`
- discovery entry: `tests/contracts/dsh-plugin-lifecycle.spec.ts`
- earliest capture layer: unit / contract spec + `document-only` ratchet
