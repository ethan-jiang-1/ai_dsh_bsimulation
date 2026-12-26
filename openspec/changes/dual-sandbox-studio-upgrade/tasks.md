# Tasks

## 1. Studio Projection, Dual Sandboxes, Iteration Diff Card & `cafe-payback` Upgrade

- [x] 1.1 Add RED tests in `tests/contracts/cockpit-studio.spec.ts` and `tests/lib/cockpit/specimen.spec.ts` (5/24 RED confirmed in `wt-05b`).
- [x] 1.2 Implement `studio.ts` / `routes.ts` DTOs, `WhatIfLab` scenario preset pills, `CashflowLab` upgrades (`payback_kind`, risk badges, interactive SVG readout, profitable-yet-cash-strained insight, `basis_refs`/`conditional_refs` chips, conditional 4th AR-days slider), `IterationDiffCard`, bilingual dictionaries, and `specimens/cafe-payback/` v13 links; cherry-picked `bfcf2ce6` cleanly.
- [x] 1.3 Verify `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify --strict-warnings`, and independent `research` subagent audit covering Changes 1–2 of Issue `05`.

## 2. Sighting

- [x] 2.1 Real entry: `/bizsim/projection?detail=studio`, Decision Desk `WhatIfLab` / `CashflowLab` / `IterationDiffCard`, and `specimen=cafe-payback`.
- [x] 2.2 Falsifier: `positive_from_start` never shows "Not reached"; strategies without `ar_days/ap_days > 0` hide the 4th slider; `cafe-payback` keeps `session_id: null` and 3 core sliders while passing simulated `v13` `crossCheckBrief`.

## Delivery Record

- 外部行为: `detail=studio` now exposes read-only `conditional_refs`, `model.scenarios[]`, `verdicts[].subagent_session_id` (`null` on specimen/offline/ambiguous), `iterationDiff`, and `posture`. `WhatIfLab` adds scenario preset pills and read-only badges for non-slider overrides; `CashflowLab` adds risk badges, interactive per-period SVG readout, profitable-yet-cash-strained insight, `basis_refs`/`conditional_refs` chips, honest `payback_kind` wording, and conditional 4th `arDaysDelta` slider; `IterationDiffCard` renders at `iteration >= 2`; `cafe-payback` adds v13 link fields while keeping `session_id: null` and 3 core sliders.
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/types.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/charts.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/iteration-diff-card.tsx`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/specimens/cafe-payback/scenarios/model.json`, `packages/bizsim-pack/specimens/cafe-payback/scenarios/SCENARIOS.md`, `packages/bizsim-pack/specimens/cafe-payback/assessment/DECISION.json`, `packages/bizsim-pack/specimens/cafe-payback/assessment/ASSESSMENT.md`, `packages/bizsim-pack/specimens/cafe-payback/deliverables/FINAL.md`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`
- 验收面: L0, L1, L3
- 证据等级: deterministic test
- 失败类: stale/shadow studio DTOs / false unrecovered payback copy / dead specimen subagent link / broken v13 brief links / layout overflow
- 选层理由: `cockpit-studio.spec.ts` + `specimen.spec.ts` + `test:client:whole` + `test:page` exercise host projection, bilingual UI, isomorphic labs, and DOM geometry directly
- 台阶: 2
- 实际跑了什么: `BSIM_TEST_WORKERS=5 pnpm test:spec` (188/189 PASS, 1916/1917; mapped `iteration-diff-card.tsx` in `packages/bizsim-pack/src/client/README.md` -> `tests/contracts/client-modules.spec.ts` 5/5 PASS); `BSIM_TEST_WORKERS=5 pnpm test:e2e` (PASS, 182s); `pnpm test:client:whole` (PASS, 45s); `pnpm test:page` (PASS, 23s); `pnpm verify --strict-warnings` (32/32 PASS); independent `research` audit `subagent:6bbac182-3871-4196-98b7-14a9fdd61f50` (`VERDICT: APPROVED`)
- 证据坐标: `runtime/logs/i05c2-spec.log`, `runtime/logs/i05c2-e2e.log`, `runtime/logs/i05c2-whole.log`, `runtime/logs/i05c2-page.log`, `runtime/logs/i05c2-verify.log`
- 先红检查: confirmed 5/24 RED in `wt-05b` (`tests/contracts/cockpit-studio.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`: missing `model.scenarios`, preset pills, cashflow risk badges, `IterationDiffCard`, and `cafe-payback` `scenarios[]`)
- 未执行的检查: `pnpm test:checks`, `pnpm test:page:dsh`, `pnpm test:mutants` (live DSH page check runs in Issue 06 closeout; CI owns mutants), live LLM turns
- 删除项: 消除 `lib/iteration-diff.ts` 中本地重复 Diff DTO 定义（改由 `shared/contracts.ts` 单源重导出），并移除 `CashflowLab` 将所有 `payback_period === null` 一刀切显示为「未回本」的误导文案。

## Deviation Register

- none: scoped directly to Change 2/2 of Issue `05`.
