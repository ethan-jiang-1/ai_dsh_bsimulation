# Proposal: cockpit-display-action-truth

## Why

The 2026-12-31 E2E audit found a family of visible contradictions: causal sensitivity rows use a lever unit instead of the KPI unit, compound units are truncated, a pathless gate error renders empty parentheses, the Guide clean-brief link opens raw FINAL, an unreadable case promises an Open it disables, studio validation failures leak raw parser text, and read-only/blocked compatibility states state a problem without naming the available route. These are one contract problem: the cockpit must not tell a different story from the data and actions it actually has.

## 可观察断言

- 入口: 真实 E2E GUI 的 GuidePage 第 1/2/5 关、Cases 的 `case-malformed` 卡片、`case-story-blocked` / `case-pev-live` 只读 Brief；`pnpm test:client:whole`、`pnpm test:page`
- 看到: 同一数量在 Guide/Cases/Brief 中单位一致且保留复合单位；clean 链接指向 clean one-pager；无路径 gate/studio 错误给可读摘要并保留技术明细；不可读提示与 disabled Open 一致；同版本漂移、只读适配和 blocked 状态说明真实下一步
- 反例: 把 UI 的 summary KPI unit 取回输入 `unit`、删掉 `format=clean`、让无路径 gate error 再次渲染空括号、恢复“仍可打开”的不可读提示、把 blocked/readonly 提示删回只有状态 → 对应契约断言红

## What Changes

- A shared causal quantity formatter preserves the summary KPI unit and compound units across GuidePage Gate 1/2/3 and the case Studio lab.
- The UI derives the causal sensitivity summary KPI unit from the selected summary node and formats `swing` with it; the persisted `CausalTornadoRow` / computed block shape stays unchanged.
- Gate errors without a file path show a localized generic message instead of empty parentheses; studio validation failures show a localized summary with raw parser text in expandable technical detail.
- GuidePage Gate 5's clean-brief link includes `format=clean`.
- Unreadable-artifact hint no longer promises an Open/remaining view the card does not offer.
- Same-version compatible drift, read-only compatibility review, and blocked disposition state truthful next-step guidance; no new GUI write path is added.
- 明确不做：不改变 `unitVocabularyError` 的接受范围，不迁移旧案 `EUR/seat/year`，不修 `probe:ui-sweep --live` 的 E2E 目标选择，不修 host 重启后的 workspace 选择，不碰 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/workspace-ui`: tighten the Cases and Quickstart/Guide requirements with display-truth scenarios (quantity formatting, clean target, unreadable hint).
- `cockpit/decision-ui`: tighten the Decision view/brief and Decision Studio requirements with display-truth scenarios (KPI units, error presentation, compatibility/blocked guidance).

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/shared/methods/what-if-causal.ts`, `packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx`, `packages/bizsim-pack/src/client/intake/guide-gates.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-*.ts`, plus contract tests.
- Compatibility: no state.json/schema/computed-block change; display-only.
- Acceptance: L1 real page + deterministic contract tests; no vendor or protected surface.

## Decomposition

- source_issue: `2026-12-31-cockpit-display-and-action-truth`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: all items are the same observable contract family — the cockpit must speak truthfully about the data and actions it actually has.
- not_split_because: unit formatting, gate/studio error presentation, clean-link targeting, and read-only/blocked guidance share the same Guide/Cases/Brief render surfaces and one regression surface; no independent capability/landing/approval boundary.
- landing_order: cockpit-display-action-truth

## Change Focus

- primary owner: cockpit display truth across Guide, Cases, Brief and Decision Studio
- seam: ui
- bounded question: can the same unit, error, link, and next-step facts be made consistent without adding a write path or changing domain semantics?
- adjacent contracts: `artifacts/scenarios` unit parsing (explicitly out of scope), `cockpit/projection` payload shape (unchanged)
- evidence seam: client contract render tests + real E2E page sighting
- not in scope: legacy unit migration, audit probe target selection, host-generation freshness
- triggered policies: none beyond the cockpit read-only and bilingual contracts

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client` display helpers and dictionaries
- discovery entry: `openspec/CAPABILITIES.md` → `cockpit/workspace-ui`, `cockpit/decision-ui`
- earliest capture layer: client contract tests (Guide/Cases/Brief render) plus E2E sighting for the real page
