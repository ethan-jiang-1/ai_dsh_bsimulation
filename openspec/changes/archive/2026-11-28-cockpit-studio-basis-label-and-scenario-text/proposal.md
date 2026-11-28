# Proposal: cockpit-studio-basis-label-and-scenario-text

## Why

In canonical v11 cases following the 13-column `basis/BASIS.md` schema and multi-column Chinese `scenarios/SCENARIOS.md` (`BUG-319`), Cockpit Studio projection (`buildStudioDetail` in `packages/bizsim-pack/src/cockpit/studio.mjs`) showed two UI data defects:
1. `basisTableMeta` and `readBasis` looked exclusively for `label`/`title`/`claim`/`assumption`/`summary`/`description` columns absent from the canonical 13-column Basis schema, making every `basis.items[].label` an empty string `""`.
2. `readScenarios` recognized only literal `delta` headers and clipped raw Markdown cells (e.g. `**...**`) at 180 chars before stripping inline formatting, producing empty `delta` strings and broken `**...*…` fragments.

## 可观察断言

- 入口: 请求 `GET /bizsim/projection?run=<run>&detail=studio`（或调用 `buildStudioDetail(runDir)`）
- 看到: 使用规范 13 列 Basis 时 `basis.items[].label` 返回可读非空摘要（显式提供 `label`/`title` 时仍优先保留）；使用中文 `关键差异`/`进入结构` 情景表时，`delta` 正确填充且 `outputs`/`delta` 在截断前先剥离成对粗体/斜体/行内代码标记而不遗留破损 `**`。
- 反例: 若撤回 `deriveBasisLabel` 与 `stripInlineMarkdown` 修复，`tests/contracts/cockpit-studio.spec.mjs` (`buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios`) 必红。

## What Changes

- Add `stripInlineMarkdown` and `deriveBasisLabel` in `packages/bizsim-pack/src/cockpit/studio.mjs` so canonical Basis rows derive a readable bounded label (`value`, `unit`, `time_scope`, `role`, or `basis_id`) when explicit `label`/`title` fields are absent.
- Recognize `delta`, `关键差异`, `差异`, and `vs_base` columns in `readScenarios`, and strip inline Markdown markers (`**`, `__`, `` ` ``, `*`) prior to clipping scenario fields.
- Add regression test in `tests/contracts/cockpit-studio.spec.mjs`.
- 明确不做：不修改规范 13 列 `basis/SKILL.md` / `gates/basis.mjs` 结构，也不覆盖已显式填写的 `label`/`title`/`outputs`/`delta` 原字段优先级。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Derive readable fallback `basis.items[].label` for canonical Basis items and strip inline Markdown before bounding Studio scenario cells.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/studio.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- Compatibility: explicit `label`/`title`/`outputs`/`delta` columns remain prioritized and `CAPS` length bounds stay preserved.
- Acceptance: `cockpit-studio.spec.mjs`, `cockpit.e2e.mjs`, `document-only.test.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-319-cockpit-studio-empty-basis-labels-and-raw-scenario-cells`
- change_count: 1
- this_change: cockpit-studio-basis-label-and-scenario-text
- carried_issues: none
- why_this_many: One read-only Studio projection mapper in `packages/bizsim-pack/src/cockpit/studio.mjs`.
- not_split_because: Both Basis label fallback and scenario Markdown stripping live inside `buildStudioDetail` (`studio.mjs`) and share one regression test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/studio.mjs`
- seam: ui
- bounded question: How should `buildStudioDetail` display readable Basis labels and clean Scenario text for canonical Chinese and English cases?
- adjacent contracts: `gates/basis.mjs`, `gates/scenario.mjs`, Cockpit client `decisionDocument`
- evidence seam: `tests/contracts/cockpit-studio.spec.mjs`
- not in scope: altering `basis/BASIS.md` columns or HTML-rendering Markdown inside JSON fields
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/studio.mjs`
- discovery entry: `GET /bizsim/projection?detail=studio` (`buildStudioDetail`)
- earliest capture layer: `tests/contracts/cockpit-studio.spec.mjs`
