# Proposal: final-deliverable-containment-and-existence-guard

## Why

`buildProjection` checks `finalFile(runDir)` containment and sets `p.final = { path: 'deliverables/FINAL.md', exists: true | false }` alongside symlink refusal errors in `p.errors`. However, `FinalLink`, `EvidenceFooter`, `briefNotReady`, and `ProcessTab`/`DecisionView`/`Brief` rendered `FinalLink` unconditionally whenever a case path existed and handed `deliverables/FINAL.md` directly to DSH's `sidebarRight.openResource('dsh-resource://file/...')`. That leaked outside files through symlinked `deliverables` directories (`BUG-292`) and opened a broken "file does not exist" preview on `not_ready` cases with no `FINAL.md` (`BUG-298`).

## 可观察断言

- 入口: 在隔离 DSH Web GUI 打开 `case-symlink`（`deliverables` 或 `deliverables/FINAL.md` 指向工作区外）或无 `FINAL.md` 的 `not_ready` 案件。
- 看到: `FINAL` 预览链接不再出现在页脚 / `briefNotReady` / `legacy` 中，且绝不调用 `openResource('dsh-resource://file/.../deliverables/FINAL.md')`。
- 反例: 移除 `FinalLink` / `EvidenceFooter` 对 `finalExists === true` 的门禁并重跑 `cockpit-documents.spec.mjs`，两条回归测试变红。

## What Changes

- Require `finalExists === true` (`Boolean(p && p.final && p.final.exists)`) inside `FinalLink` before rendering an anchor or calling `openDocument`.
- Thread `finalExists` from `EvidenceFooter`, `briefNotReady`, `Brief`, `DecisionView`, and `ProcessTab`.
- Update `EvidenceFooter` to return `null` when neither `finalExists` nor any ran evidence document exists.
- Update the synthetic delivered fixture in `tests/contracts/cockpit-documents.spec.mjs` to declare `final: { path: 'deliverables/FINAL.md', exists: true }`.
- 明确不做：不改变 `/bizsim/final` 路由现有 containment 语义，不隐藏合法交付物的原生预览入口。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: gate `FinalLink` and `EvidenceFooter` on verified `p.final.exists === true` so symlink-blocked and missing `FINAL.md` files never render dead links or invoke `openResource`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: backward-compatible for all valid cases whose `buildProjection` emits `final: { exists: true }`.
- Acceptance: `tests/contracts/cockpit-documents.spec.mjs`, `pnpm backlog:prove-red BUG-292-...`, `pnpm backlog:prove-red BUG-298-...`

## Decomposition

- source_issue: `BUG-292-symlink-final-escapes-via-dsh-resource-preview`
- change_count: 1
- this_change: `final-deliverable-containment-and-existence-guard`
- carried_issues: `BUG-298-not-ready-final-link-opens-missing-file-preview`
- why_this_many: one shared `FinalLink` / `EvidenceFooter` existence+containment gate handles both symlink refusals and missing `FINAL.md`
- not_split_because: both bugs fail because `FinalLink` ignored `p.final.exists === false`
- landing_order: 2

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/primitives.mjs`
- seam: ui
- bounded question: Does client rendering refuse to render or dispatch `dsh-resource://file/.../deliverables/FINAL.md` whenever `p.final.exists !== true`?
- adjacent contracts: `/bizsim/final`, `finalProjection`, `DeliverableTurnCard`, `SessionHeaderChip`
- evidence seam: `tests/contracts/cockpit-documents.spec.mjs`
- not in scope: `vendor/dsh` `ui-sidebar-documentpreview`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/primitives.mjs`
- discovery entry: Cockpit `Brief` / `DecisionView` / `ProcessTab` / `Cases` preview `FINAL` link
- earliest capture layer: `tests/contracts/cockpit-documents.spec.mjs`
