# Tasks

## 1. Host lifecycle, route error codes, catch observability, and state narrowing

- [x] 1.1 Wrap `admitConnection` inside `connectionChild.effect` with cleanup in `packages/bizsim-pack/src/index.ts` and add Cordis dispose/re-provide test in `tests/contracts/dsh-plugin-lifecycle.spec.ts`
- [x] 1.2 Add `codedError` in `lib/value.ts`, attach `.code` in `case-create.ts`/`workspace.ts`/`pack-accept.ts`/`new-case.ts`/`workspaceOfRequest`, replace `rawMessage` regex cascades in `routes.ts`, and test code mapping in `tests/lib/cockpit/routes-adversarial.spec.ts`
- [x] 1.3 Report corrupt `logs/present.jsonl` lines in `projection-enrichment.ts`, replace 13 silent `emptyCatch` blocks in `host/workspace.ts` and `scripts/bsim/commands/{doctor,migrate,start}.ts`, ratchet `checks/quality/document-debt.baseline.json` downward, and update `tests/checks/gates/document-only.test.ts`
- [x] 1.4 Export additive `PostBasisPhase`, `PostBasisRunState`, `ClosedRunState`, `BlockedRunState`, and type guards in `lib/state.ts`, adopt them in `publish.ts`/`projection-enrichment.ts` (`brief-readiness.ts` does not inspect `phase`/`basis_digest`), and add `tests/lib/run/state-narrowing.spec.ts`

## 2. Sighting

- [x] 2.1 Real entry: `applyHost` on Cordis `Context`, `/bizsim/*` routes, `buildProjection`, `publishRun`, `pnpm verify --strict-warnings`
- [x] 2.2 Falsifier: verify `connection` disposal fails closed (`401`), unknown/`__proto__` error codes fall back safely, and lowering `emptyCatch` fails `checkDocumentOnly` when exceeded

## Delivery Record

- 外部行为: `connection` disposal clears `admitConnection` (401 fail-closed, recovers on re-provide); cockpit route error messages resolve via `.code` lookup tables; corrupt `logs/present.jsonl` lines surface in `projection.errors`; `emptyCatch` ceiling ratchets downward from 59; additive state guards exported.
- 影响面: `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/case-create.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `packages/bizsim-pack/src/lib/pack-accept.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `checks/quality/document-debt.baseline.json`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/README.md`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/cockpit/round2-projection-truth.spec.ts`, `tests/lib/run/state-narrowing.spec.ts`, `tests/checks/gates/document-only.test.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: stale host closure / regex-coupled route error classification / silent error swallowing / unnarrowed run state
- 选层理由: real Cordis Context lifecycle spec, in-process route adversarial spec, pure state-guard unit spec, and `document-only` gate test are the lowest seams that observe each class directly.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `vitest run` on lifecycle/routes/projection/state-narrowing/publish/document-only/baseline-guard (7 files, 107/107 PASS), `pnpm verify --strict-warnings` (32/32 PASS)
- 证据坐标: `runtime/reports/verify/2026-12-27T14-23-45-374Z.json`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/cockpit/round2-projection-truth.spec.ts`, `tests/lib/run/state-narrowing.spec.ts`, `tests/checks/gates/document-only.test.ts`
- 先红检查: `emptyCatch` count lowered 59 -> 45 and `document-only.test.ts` confirms ceiling 44 fails (`[error-swallow-ratchet:emptyCatch] count (45) exceeds ceiling 44`); `dsh-plugin-lifecycle.spec.ts` asserts `staleCalls === 1` and `401` after `connection` disposal.
- 未执行的检查: `none`
- 删除项: removed 4 `rawMessage` regex cascades in `routes.ts` and 13+ silent `emptyCatch` blocks across `host/workspace.ts`, `projection-enrichment.ts`, and `scripts/bsim/commands/{doctor,migrate,start}.ts`.

## Deviation Register

- none: scoped directly to Wave 3 audit findings
