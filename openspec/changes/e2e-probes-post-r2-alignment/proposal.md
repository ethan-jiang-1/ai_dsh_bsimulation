# Proposal: e2e-probes-post-r2-alignment

## Why

After the Wave 2 UX/UI bug fixes (`BUG-291..300`), several selectors and expectations in `probes/e2e/journey.mjs` and `probes/e2e/cockpit-shot.mjs` drifted from HEAD (`BUG-302`):
1. `journey.mjs` `J4` and `J5` count all `.bsim-doc button` elements as HITL answer controls, misclassifying legitimate read-only evidence drawer buttons inside `.bsim-doc-actions` and the `AskOptions` fold toggle (`aria-expanded`).
2. `journey.mjs` `J9` skips `/bizsim/final` 400 verification when `FinalLink` correctly omits the symlinked `FINAL` link (`BUG-292`).
3. `journey.mjs` `J13` uses bare `clickExact(target.label)` instead of selecting the `.bsim-choice` pace radio control (`input[name="pace"]`) whose normalized label includes `label — hint`.
4. `cockpit-shot.mjs` treats `runs/<slug>` literally as the picker workspace name instead of resolving the parent workspace while targeting `<slug>`, and exits `0` even when workspace picking, panellist opening, or section navigation fails.

## 可观察断言

- 入口: `probes/e2e/journey.mjs` (`J1..J19`) 与 `probes/e2e/cockpit-shot.mjs` 驱动的真实隔离 DSH Web GUI + 无头 Chrome。
- 看到: `J4`/`J5` 仅将非 `.bsim-doc-actions` 且非折叠开关的交互控件计为答题按钮；`J9` 断言 symlink `FINAL` 链接被省略并直接请求 `/bizsim/final?run=...` 返回 `400` (`symlink-final`)；`J13` 选中并保存目标 `pace`；`cockpit-shot.mjs` 支持 `--workspace <project>/runs/<slug>` 并在导航失败时非 0 退出。
- 反例: 若恢复旧选择器或忽略导航失败，`tests/checks/e2e/probes-ia.test.mjs` 立即变红。

## What Changes

- Update `J4`, `J5`, `J9`, and `J13` in `probes/e2e/journey.mjs` to match the post-R2 client DOM and server contract.
- Update `probes/e2e/cockpit-shot.mjs` to resolve parent workspace from `--workspace .../runs/<slug>`, target `<slug>` inside Cases, and throw explicit errors on failed workspace/sidebar/view navigation.
- Add `tests/checks/e2e/probes-ia.test.mjs` regression coverage.
- Read optional Cordis host services (`uiWorkspace`, optional plugins) solely via `get(...)` instead of falling back to direct un-injected property reads on Cordis `ctx` / `scope` proxies, and mark `AskOptions` fold toggle buttons with `aria-expanded` for accessibility and unambiguous E2E distinction from HITL answer controls.
- 明确不做：不改变 `vendor/dsh` 主程序或扩展其插件契约。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: strict Cordis proxy optional-service activation and `AskOptions` fold-button `aria-expanded` accessibility

## Impact

- Owner files: `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/checks/e2e/probes-ia.test.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`
- Compatibility: Probe alignment plus non-breaking client activation & accessibility fix.
- Acceptance: `node --test tests/checks/e2e/probes-ia.test.mjs tests/contracts/cockpit-cases-client.spec.mjs && pnpm typecheck`, `pnpm backlog:prove-red BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions`, plus live isolated Chrome run of `dsh-page.mjs` (9/9), `journey.mjs` (19/19), and `cockpit-shot.mjs`.

## Decomposition

- source_issue: `BUG-302-e2e-probes-post-r2-journey-and-cockpit-shot-regressions`
- change_count: 1
- this_change: `e2e-probes-post-r2-alignment`
- carried_issues: none
- why_this_many: single E2E probe alignment across `journey.mjs` and `cockpit-shot.mjs`
- not_split_because: both scripts belong to the `probes/e2e` live-browser probe suite drifted after Wave 2
- landing_order: 1

## Change Focus

- primary owner: `probes/e2e/journey.mjs` and `probes/e2e/cockpit-shot.mjs`
- seam: gate
- bounded question: How should post-Wave-2 `journey.mjs` and `cockpit-shot.mjs` target current read-only buttons, omitted symlink links, pace radio inputs, run-path workspaces, and loud failure exits?
- adjacent contracts: `probes/e2e/dsh-page.mjs` (P3a page gate)
- evidence seam: `tests/checks/e2e/probes-ia.test.mjs`
- not in scope: altering product UI copy, server routes, or OpenSpec requirements
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/journey.mjs`
- discovery entry: `node probes/e2e/journey.mjs` and `node probes/e2e/cockpit-shot.mjs`
- earliest capture layer: `tests/checks/e2e/probes-ia.test.mjs`
