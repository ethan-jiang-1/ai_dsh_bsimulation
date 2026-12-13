# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression `tests/lib/host/host-typed-tools.spec.ts :: mode=view viewer session remains read-only and never hijacks session_id after host restart`: boot a viewer, dispose, then boot a fresh module graph (a restarted host) sharing the same `DSH_HOME` and resume the same session id.
- [x] 1.2 Persist the viewer mark in `markHostViewSession` / `clearHostViewSession` / `isHostViewSession` (`src/host/workspace.ts`) under `hostStateDirOf(ctx)` (`src/host/trace-log.ts`), keeping the process-local set as the fast path and the no-home fallback.
- [x] 1.3 Record the decisions and non-goals in `design.md`; the conformance is to `cockpit/ui::Case session binding, viewer retirement, and new-case entry stay isolated` and `platform/host-boundary::The host half registers Lead-only case-scoped BizSim typed tools`, so no spec delta.

## 2. Sighting

- [x] 2.1 Real entry: `POST /bizsim/session/enter` (`mode: 'view'`) on an unclaimed case, then a resumed session in a fresh module graph; the typed tools stay hidden, `bizsim_calc({ write: true })` is denied, `scenarios/model.json` is byte-identical, and `state.session_id` stays `null`.
- [x] 2.2 Falsifier: the reverse patch makes `isHostViewSession` read the process-local set only; the named regression must go red.

## Delivery Record

- 外部行为: a read-only viewer stays read-only after the host restarts — no typed tools, no case writes, and no `state.session_id` claim — while an explicit `mode: 'bind'` still grants writable Lead access and a home-less context keeps the in-memory fallback.
- 影响面: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `tests/lib/host/host-typed-tools.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: role isolation / persistence (a session fact surviving a restart) / state-immutability (no claim on an unclaimed case)
- 选层理由: the defect needs a *second host* over the same durable state, so the permanent regression runs a real `AgentLoop` twice with a fresh module graph; a unit test on the set cannot show the restart.
- 台阶: 4
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/host/host-typed-tools.spec.ts` (10 tests); `pnpm exec vitest run ... tests/lib/host tests/contracts` (54 files, 353 tests); `pnpm verify:fast`.
- 证据坐标: `tests/lib/host/host-typed-tools.spec.ts` (`mode=view viewer session remains read-only and never hijacks session_id after host restart`)
- 先红检查: boot-1 assertions pass and the resume (`boot-2`) assertion fails — `read-only viewer must not see bizsim_calc` (`false !== true`); after the fix the same command passes; `pnpm backlog:prove-red BUG-735-host-view-session-lost-on-restart-allows-write-and-hijack` RED → GREEN recorded in the card.
- 未执行的检查: `pnpm test` full lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- none: aligns with the planned Wave 1 change 2 (`BUG-735`).
