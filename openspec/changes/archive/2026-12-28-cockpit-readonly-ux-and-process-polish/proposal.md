# Proposal: cockpit-readonly-ux-and-process-polish

## Why

After Waves 1–3 fixed schema protocol compatibility, lifecycle write safety, and artifact schema drift, the Cockpit UI and read-only projections still surface false blockers and confusing English/stale diagnostics on historical and terminal cases:
1. `process.ts` fails to clear `check:trace FAIL` on `advance:closed PASS`, checks `blockedByGate` before `done` on historical closed cases, and raises `pev.verdict === 'fail'` exceptions on terminal runs.
2. `projection-enrichment.ts` emits `compatible_drift` blockers on terminal cases; `DossierDeliverySection` mislabels `superseded` as `draft`; `surface.css` lacks `.bsim-dot--superseded` / `.bsim-dot--idle`; `LiveStepStrip` downgrades `superseded` to `pending`.
3. `studio.ts` attaches unavailable subagent links; `IterationDiffCard` hides the first rerun (`iteration === 1`) and overwrites localized copy with raw English `diff.basis.note`; `CashflowLab` `arDaysDelta` slider mutates non-selected strategies.
4. `unreadableRowHint` misattributes optional artifact errors to `state.json`; `gateFileNames`/`gateArtifactList` leak full English sentences; `seat.*` lacks normalization and coverage; `PanelSpectrumMatrix` omits `other` from counts; `clean-export.ts` leaves orphaned `-` bullets after stripping digest lines.

## 可观察断言

- 入口: `GET /bizsim/projection`, `GET /bizsim/projection?detail=process|studio`, `DecisionView`, `ProcessTab`, `Cases`
- 看到: 历史 `v11` 已发布闭案显示 `closed.stage === 'done'` 且 `exception === null`、终态案无 `compatible_drift` blocker/按钮、`superseded` 有独立状态与灰点、首次重跑 diff 可见、AR 滑块仅改选中策略、席位/状态/报错归因清晰中文化
- 反例: 若在 `process.ts` 移除 `check:trace` 清除或恢复 `iteration < 2`，`cockpit-process.spec.ts` 与 `cockpit-studio.spec.ts` 立即变红

## What Changes

- Clear `check:trace` on `advance:closed PASS`, use `effectiveStateSchemaVersion` in `markCoveredGates`, prioritize `'done'` on historical closed runs in `stageOf`, and skip `pev.verdict === 'fail'` exceptions on terminal runs in `process.ts`.
- Suppress `compatible_drift` blockers (and mark `recoverable: false`) on terminal (`closed`/`superseded`) runs in `projection-enrichment.ts` and `CompatBreakerBanners`.
- Render distinct `superseded` delivery status, `.bsim-dot--superseded` / `.bsim-dot--idle` CSS dots, and `superseded` step state in `LiveStepStrip`.
- Filter `matchSubagentForLens` to `available === true`, show `IterationDiffCard` from `iteration >= 1` using localized `studio.iterDiffBasisUnavailable`, and scope `CashflowLab` `arDaysDelta` to the active strategy only.
- Fix `unreadableRowHint`, `gateFileNames`/`gateArtifactList`, `canonicalSeatLabel` + expanded bilingual `seat.*` keys, `PanelSpectrumMatrix` `other` count, and orphaned `-` bullets in `clean-export.ts`.
- 明确不做：不原地改盘 `runtime/default-bsim-workspace/runs/`、不改 `POST /bizsim/run-settings` HTTP `500`、不上调 `SUPPORTED_SCHEMA_MIN`（留待最终 `T-028` 退场变更）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: clear `check:trace` on `advance:closed PASS`, preserve `'done'` on historical closed runs, exempt terminal PEV fail exceptions, suppress terminal `compatible_drift` blockers, and filter unavailable panelist subagents.
- `cockpit/decision-ui`: render distinct `superseded` state, hide terminal `compatible_drift` banner, show `IterationDiffCard` from `iteration >= 1` with localized fallback, scope `CashflowLab` `arDaysDelta`, fix `unreadableRowHint`, `gateFileNames`/`gateArtifactList`, `seat.*` normalization/dictionary, `other` count, and `clean-export.ts` bullets.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/client/contract/{cases.ts,surface.css,primitives.tsx,trust-proof.ts,clean-export.ts,dictionaries-zh.ts,dictionaries-en.ts}`, `packages/bizsim-pack/src/client/decision/{iteration-diff-card.tsx,charts.tsx,dossier-sections.tsx,brief.tsx,cashflow-lab.tsx}`, `packages/bizsim-pack/src/client/process/process.tsx`
- Compatibility: preserves current `v14` post-publish tamper `blocked` contract and `POST /bizsim/run-settings` HTTP `500`.
- Acceptance: `cockpit-process.spec.ts`, `cockpit-studio.spec.ts`, `cockpit-client-surfaces.spec.ts`, `cockpit-client.spec.ts`, read-only audit of all 6 `v11` cases, and `pnpm verify:closeout`.

## Decomposition

- source_issue: `2026-12-28-cockpit-readonly-ux-and-process-polish`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single cohesive cockpit read-only projection and UI polish family spanning 2 capabilities
- not_split_because: projection semantics and client rendering verify together against the 6 real `v11` cases
- landing_order: 1. `cockpit-readonly-ux-and-process-polish`

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/process.ts` & `packages/bizsim-pack/src/client/decision/`
- seam: ui
- bounded question: How should terminal, historical, and degraded runs render calmly and accurately across Cockpit views without mutating disk?
- adjacent contracts: `cockpit/projection`, `cockpit/decision-ui`
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`
- not in scope: `runtime/default-bsim-workspace/runs/` writes, `POST /bizsim/run-settings` status code, `SUPPORTED_SCHEMA_MIN`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/process.ts` & `packages/bizsim-pack/src/client/decision/`
- discovery entry: `GET /bizsim/projection?detail=process|studio`
- earliest capture layer: `tests/lib/cockpit/cockpit-process.spec.ts` & `tests/contracts/cockpit-studio.spec.ts`
