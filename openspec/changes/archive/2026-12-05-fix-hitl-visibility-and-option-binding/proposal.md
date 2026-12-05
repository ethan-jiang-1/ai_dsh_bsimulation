# Proposal: fix-hitl-visibility-and-option-binding

## Why

Six defects across the communication reference template and client HITL presentation broke decision card accuracy and cross-surface parity:
1. `BUG-587`: When `candidate_disposition` (H2) was pending, `Brief` and `DecisionView` rendered authored `brief.ask` strategic advice options with a `(Recommended)` badge instead of the protocol adoption set (`adopt`, `revise`, `alternative`, `reject`) with no recommendation.
2. `BUG-588`: When `review_route` (H1) was pending, authored unrecordable options (`rework`, `abandon`) leaked onto decision cards while valid options like `stop` were missing.
3. `BUG-590`: `COMMUNICATION.md` H2 templates in Chinese (§3) and English (§8.4) exemplified `(Recommended)` on option 1 (`Adopt`).
4. `BUG-575`: When `p.ask.recorded.option` used a different taxonomy (e.g. `adopt`) than `brief.ask.options` (e.g. `proceed_capped` on closed cases), `✓ Recorded` vanished silently.
5. `BUG-579`: `briefNotReady` suppressed `p.ask.hitl` and `nextStepLabel` completely whenever `readiness.state === 'not_ready'`.
6. `BUG-589`: `decisionDocument` omitted the `.bsim-hitl-cue` tag/focus banner and `brief.next` step cue that `briefDocument` displayed.

## 可观察断言

- 入口: `COMMUNICATION.md`（H2 中文/英文模板）、`Brief`（`not_ready` 与 `ready`）、`DecisionView` 与 `AskOptions`。
- 看到: H2 模板无 `(Recommended)`；待决 H2 卡显示 `adopt/revise/alternative/reject` 且无推荐标记；待决 H1 卡仅显示可落账选项且保留合法推荐；不匹配选项表的已记录决策以独立 `✓ 已记录` 摘要呈现；`not_ready` 简报与 `DecisionView` 统一展示待决 HITL 类型、问题、选项与下一步。
- 反例: 回退 `COMMUNICATION.md`、`helpers.mjs`、`primitives.mjs`、`brief.mjs`、`decision-studio.mjs` 任一对应改动，`BUG-590`/`BUG-587`/`BUG-588`/`BUG-575`/`BUG-579`/`BUG-589` 的永久回归立即红灯。

## What Changes

- `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`: remove `(Recommended)` from Chinese (§3) and English (§8.4) H2 templates and clarify the H2 no-recommendation rule in prose.
- `packages/bizsim-pack/src/client/helpers.mjs` + `dictionaries-{zh,en}.mjs`: add `allowedHitlOptions`, `nextStepLabel`, unmatched-recorded flags in `askOptions`, and protocol-aligned `askWithRecorded` resolution (`candidate_disposition` strict enumeration with `recommended = null`; `review_route` filtering invalid options and synthesizing missing legal options).
- `packages/bizsim-pack/src/client/primitives.mjs`: guard optional `React.useState` in `AskOptions`, translate synthesized `labelKey`/`consequenceKey`, and render explicit `✓ Recorded` summary when `view.unmatchedRecorded && view.recordedEntry`.
- `packages/bizsim-pack/src/client/surfaces/brief.mjs` + `decision-studio.mjs`: surface pending HITL cue + `AskOptions` + `nextStepLabel` inside `briefNotReady` and align `decisionDocument` with `briefDocument`'s `.bsim-hitl-cue` and `brief.next`.
- Rebuild `packages/bizsim-pack/client/client.js`.
- 明确不做：不改变 `bsim decide` 后台写入校验逻辑，不隐藏 H0/H1 合法推荐项，也不破坏 `AskOptions` `ASK_LIMIT = 3` 折叠阈值。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `packages/bizsim-pack/src/client/{helpers,primitives,dictionaries-zh,dictionaries-en}.mjs`, `packages/bizsim-pack/src/client/surfaces/{brief,decision-studio}.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/{executive-language,cockpit-documents,cockpit-client}.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: H0/H1/no-HITL recommendation badges remain intact; closed cases keep `BUG-565` recorded badge; `briefNotReady` preserves `elementReact` compatibility.
- Acceptance: `tests/contracts/{executive-language,cockpit-documents,cockpit-studio,cockpit-client,cockpit-cases-client,cockpit-surface}.spec.mjs`, `pnpm test:bilingual`, `pnpm backlog:prove-red` x6

## Decomposition

- source_issue: `BUG-587-h2-card-shows-wrong-options-and-recommended`
- change_count: 1
- this_change: fix-hitl-visibility-and-option-binding
- carried_issues: `BUG-575-recorded-decision-badge-taxonomy-mismatch`, `BUG-579-notready-brief-hides-pending-hitl`, `BUG-588-h1-card-lists-unrecordable-options`, `BUG-589-decision-studio-missing-hitl-cue`, `BUG-590-communication-template-h2-recommended`
- why_this_many: 单一契约家族（`cockpit/ui` 与 `COMMUNICATION.md` 的 HITL 决策卡选项绑定、已记录标注及跨面提示可见性）
- not_split_because: 6 张卡共同约束「HITL checkpoint → `AskOptions`/`COMMUNICATION` 卡片 → Brief/Studio 提示」这一条渲染与规范链路
- landing_order: 1 of 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/helpers.mjs`
- seam: ui
- bounded question: 如何让 HITL 模板、Brief（含 `not_ready`）与 DecisionView 始终展示合法可落账选项、严格区分 H2 禁推荐规则、不漏标已记录决策？
- adjacent contracts: `BUG-565` (`askWithRecorded` existing option matching), `BUG-562` (readonly `briefNotReady`), `ASK_LIMIT = 3` fold toggle (`aria-expanded`)
- evidence seam: `tests/contracts/{executive-language,cockpit-documents,cockpit-client}.spec.mjs`
- not in scope: altering `projection.mjs` `pendingHitl` or `bsim decide` CLI writer enums
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/helpers.mjs`
- discovery entry: `tests/contracts/cockpit-documents.spec.mjs`
- earliest capture layer: `tests/contracts/{cockpit-documents,cockpit-client,executive-language}.spec.mjs`
