# Tasks

## 1. Real DSH client/host boundary contract spec

- [ ] 1.1 Write `dsh-client-contracts.spec.mjs` under `tests/contracts/` validating `dshIcon` / `PRIMITIVES` exports, DSH client service method names & required arities (`layout`, `inputActions`, `sidebarRight`, `sidebarRightTabs`, `uiWorkspace`, `commandUi`, `shortcuts`), and host `Config` schema shapes against real `vendor/dsh` sources, including negative cases (nonexistent icon, `layout.openMainPanel`, 1-arg `inputActions.insertText`, invalid `Config`).

## 2. Whole-client interactive journeys & pre-push wiring

- [ ] 2.1 Expand `tests/contracts/dsh-whole-client.vitest.ts` to exercise Quickstart/`/bizsim cases` -> `Cases` (`layout.selectPanel`), `ImportFolderEntry` via real `InputFacade` + dismissed `QuickstartDock` feedback, `/pace` pre-hydration protection, `ExpertToolCard` 4-role real icons & `runPath` artifact open, and `WhatIfLab` cross-`runPath` reset + missing-`readiness` degradation.
- [ ] 2.2 Add `pnpm test:client:whole` to `tools/dev/hooks/pre-push`.

## 3. 390px narrow composer geometry guard & testing docs

- [ ] 3.1 Add `composerNarrow390` check (zero overflow, pairwise zero button overlap, open `.bsim-pace-menu` within 390px viewport) to `probes/e2e/dom-replay.mjs` and add a deterministic known-bad geometry negative test in `tests/checks/e2e/`.
- [ ] 3.2 Update `docs/engineering/testing.md`, `tests/contracts/README.md`, `tests/checks/README.md` (if new checks test added), and `checks/test/suite-census.json`.

## 4. Sighting

- [ ] 4.1 Real entry: run `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:checks`, and `pnpm verify:fast`; verify all green.
- [ ] 4.2 Falsifier: verify negative tests fail on nonexistent DSH icon / `layout.openMainPanel` / 1-arg `insertText` / overlapping 390px rects.

## Delivery Record

- 外部行为: Tooling/test-only guardrails (`skip_specs: true`); no shipped product behavior change.
- 影响面: `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`, `tools/dev/hooks/pre-push`, `docs/engineering/testing.md`, `tests/contracts/README.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: DSH host/client API & icon drift, interactive UI state/hydration/cross-case regressions, 390px composer layout overlap/clipping
- 选层理由: Pure unit specs with hand-rolled fake `ctx` stubs are blind to real `vendor/dsh` exports and multi-plugin runtime wiring; AST validation against real `vendor/dsh`, 66-plugin `TestClient.start`, and single-Chrome 390px `dom-replay.mjs` are the lowest seams that catch each failure class deterministically.
- 台阶: 4
- 实际跑了什么: (filled at landing)
- 证据坐标: (filled at landing)
- 先红检查: (filled at landing)
- 未执行的检查: (filled at landing)

## Deviation Register

- none: all work stays strictly within tests, probes, pre-push hook, and testing docs (`skip_specs: true`).
