# Proposal: cases-keyboard-accessibility

## Why

In `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `CaseCard` renders a plain `<div className="bsim-case">` with `onClick` and no `tabIndex`, `role`, `aria-pressed`, or `onKeyDown` handler. Keyboard users cannot `Tab` to case cards or activate them with `Enter`/`Space`, and clicking a card leaves browser focus on `document.body` outside `<section className="bsim-cases-page">`, causing `Escape` to fail to dismiss `CaseDetailPane` (`BUG-288`).

## 可观察断言

- 入口: `Cases` 主面板中的案件卡片列表与右侧预览画布
- 看到: 每张案件卡可通过 `Tab` 获得焦点（含清晰的 `:focus-visible` 焦点环，`role="button"`、`aria-pressed`），按 `Enter` / `Space` 可选中并打开右画布预览（不误触子按钮「打开」）；选中预览后即使焦点不在列表子树内部（如 `document.body`），直接按 `Escape` 也可可靠收起预览画布
- 反例: 若去掉 `CaseCard` 键盘可达属性或 `Cases` 的文档级 `Escape` 监听，`tests/contracts/cockpit-cases-client.spec.mjs` 中 `Cases card supports keyboard activation and Escape dismisses preview without internal focus` 立即转红

## What Changes

- Add `tabIndex: 0`, `role: 'button'`, `'aria-pressed': Boolean(props.selected)`, and `onKeyDown` (`Enter`/`Space`, guarded by `target === currentTarget`) on interactive `CaseCard` elements in `packages/bizsim-pack/src/client/surfaces/cases.mjs`.
- Register a `document` `keydown` listener in `Cases` (`packages/bizsim-pack/src/client/surfaces/cases.mjs`) while `selectedPath` is active so pressing `Escape` closes the detail preview regardless of element focus.
- Style `.bsim-case` (`cursor: pointer`) and `.bsim-case:focus-visible` with DSH primary focus ring in `packages/bizsim-pack/src/client/shell.mjs`.
- Rebuild `packages/bizsim-pack/src/client/client.js` and add regression coverage in `tests/contracts/cockpit-cases-client.spec.mjs`.
- 明确不做：不抢占卡片内部嵌套「打开」按钮的键盘点击行为；不破坏列表外普通快捷键交互。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `CaseCard` is keyboard-focusable and activatable via `Enter`/`Space` with visible focus styling, and `Escape` dismisses `CaseDetailPane` even when focus is outside `.bsim-cases-page`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward compatible; preserves mouse click selection and nested open button `stopPropagation()`.
- Acceptance: `tests/contracts/cockpit-cases-client.spec.mjs` (`Cases card supports keyboard activation and Escape dismisses preview without internal focus`) and `pnpm backlog:prove-red BUG-288-cases-keyboard-accessibility-and-escape-broken`.

## Decomposition

- source_issue: `BUG-288-cases-keyboard-accessibility-and-escape-broken`
- change_count: 1
- this_change: `cases-keyboard-accessibility`
- carried_issues: none
- why_this_many: single `Cases` master-detail keyboard focus & dismissal contract (`BUG-288`)
- not_split_because: card focusability/activation (`CaseCard`), focus ring (`shell.mjs`), and `Escape` dismissal (`Cases`) belong to one accessibility interaction
- landing_order: Wave C Change 8

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: How do `Cases` cards support full keyboard navigation and reliable `Escape` preview dismissal?
- adjacent contracts: `Cases` Master-Detail selection & preview in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`
- not in scope: global DSH shortcut interception
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: `_backlog/bugs/BUG-288-cases-keyboard-accessibility-and-escape-broken.md`
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs`
