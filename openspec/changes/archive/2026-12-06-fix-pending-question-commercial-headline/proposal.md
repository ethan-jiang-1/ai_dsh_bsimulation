# Proposal: fix-pending-question-commercial-headline

## Why

When a run is still awaiting `H0` framing confirmation (`RUN.md` question is `(H0 pending)` or empty), `cockpit/projection.mjs` normalizes `run.question` to `null`. While `Cases` already routed through `client/cases.mjs::caseQuestion(t, q)` to show `立项待确认` / `Framing pending`, `CockpitHub`, `ambient.mjs` (`CaseProgressDock`, `SessionHeaderChip`, `DeliverableTurnCard`), and `DecisionView` each had separate ad-hoc fallbacks that fell back directly to `p.run.id` (exposing raw internal `case-*` slugs like `case-notready`, BUG-599), violating `openspec/specs/cockpit/ui/spec.md` (`Decision view and brief surface present evidence, countercase, and HITL cues`, `Every cockpit string is bilingual and key-complete`, and `Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions`).

## 可观察断言

- 入口: 在安装了 `dsh-bizsim-pack` 的 DSH Web 中打开 `H0` 尚待确认（`run.question === null`）的案件。
- 看到: 右栏 `CockpitHub` 顶栏、输入卡上方 `CaseProgressDock`、顶部 `SessionHeaderChip` 弹层、`DeliverableTurnCard` 与 `DecisionView` 顶栏统一显示商业人话 `立项待确认` / `Framing pending`（与 `Cases` 页一致），并将原始 `case-*` 目录名保留在 `title` 悬停提示中。
- 反例: 退回 `cockpit-hub.mjs`/`ambient.mjs`/`decision-studio.mjs` 回退到 `p.run.id` 的旧逻辑；`tests/contracts/dsh-whole-client.vitest.ts` 对应回归必红。

## What Changes

- 统一增强 `packages/bizsim-pack/src/client/cases.mjs::caseQuestion(t, question)`（补齐 `.trim()` 规范化）。
- 为 `packages/bizsim-pack/src/client/primitives.mjs::SurfaceHeader` 支持 `levelTitle` 悬停提示，并在 `CockpitHub` 传入 `p.run.id`。
- 将 `CockpitHub`（`cockpit-hub.mjs`）、`ambient.mjs`（`caseHeadline` 覆盖 `SessionHeaderChip`/`CaseProgressDock`/`DeliverableTurnCard`）与 `DecisionView`（`decision-studio.mjs`）三处重复标题回退全部收敛到单一 `caseQuestion(t, p.run.question)`，同时把 `p.run.id` 保留在 `title` 属性。
- 重新构建 `packages/bizsim-pack/client/client.js`，并在 `tests/contracts/dsh-whole-client.vitest.ts` 与 `tests/contracts/cockpit-surface-parity.spec.mjs` 补齐真实 `run.question === null` 跨表面回归。
- 明确不做：不改 `cockpit/projection.mjs` 的 `run.question = null` 只读协议，不改已有明确商业问题案件的优先展示行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: 保持 `projection.mjs` 协议不变，保持 `title` 悬停可审计内部 `run.id`。
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-surface-parity.spec.mjs` + `pnpm backlog:prove-red BUG-599-pending-question-leaks-raw-slug-in-cockpit` 全绿。

## Decomposition

- source_issue: `BUG-599-pending-question-leaks-raw-slug-in-cockpit`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract: single shared commercial headline fallback (`caseQuestion`) across all cockpit surfaces; 1 card, 1 landing.
- not_split_because: all 5 surfaces consume the same `caseQuestion(t, p.run.question)` helper and verify together.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/cases.mjs` (`caseQuestion`) + `surfaces/{cockpit-hub,ambient,decision-studio}.mjs` + `primitives.mjs`
- seam: ui
- bounded question: How do all cockpit surfaces format a pending-H0 (`run.question === null`) case consistently with `Cases` without leaking raw `case-*` slugs?
- adjacent contracts: Confirmed business questions still take precedence; `projection.mjs` read-only JSON contract remains unchanged.
- evidence seam: 66-plugin real DSH Web runtime (`tests/contracts/dsh-whole-client.vitest.ts`) + real-disk SSR parity matrix (`tests/contracts/cockpit-surface-parity.spec.mjs`).
- not in scope: `vendor/dsh`, `BUG-600/601`.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/cases.mjs` (`caseQuestion`)
- discovery entry: real DSH Web opening `case-notready` (`RUN.md` `(H0 pending)`)
- earliest capture layer: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-surface-parity.spec.mjs`
