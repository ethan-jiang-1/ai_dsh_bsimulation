# Proposal: client-null-state-guards

## Why

- `BUG-243`: Two Cockpit client components dereference nullable state without guarding for `null`: `SettingsTab` (`packages/bizsim-pack/src/client/surfaces/settings.mjs`) passes `settings: null` to `SettingsGroup` when `loading` is false and `error` is null (e.g. a response lacking `settings`), throwing `TypeError: Cannot read properties of null (reading 'pace')`; `ProcessTab` (`packages/bizsim-pack/src/client/surfaces/process.mjs`) reads `p.readiness.state` at line 44 without checking `p.readiness`, throwing `TypeError: Cannot read properties of null (reading 'state')`.

## 可观察断言

- 入口: Cockpit `SettingsTab`、`ProcessTab`（`packages/bizsim-pack/src/client/surfaces/{settings,process}.mjs` 及打包产物 `client.js`）
- 看到: 当 `view` 为 `{ loading: false, error: null, settings: null }` 或投影 `p.readiness` 为 `null`/缺省时，两个组件均正常渲染可见降级提示（不抛 `TypeError` 崩溃 UI）。
- 反例: 若移除 `!settings` 或 `p.readiness &&` 防御，`tests/lib/cockpit/reachability.spec.mjs` 对应回归用例变红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/settings.mjs`: handle `!settings` in `SettingsTab` before rendering `SettingsGroup` by rendering an error state using existing i18n key `settings.entryUnread`, and guard `SettingsGroup` lookup safely.
- `packages/bizsim-pack/src/client/surfaces/process.mjs`: guard `p.readiness && p.readiness.state === 'not_ready' && !d` consistently with line 24.
- `packages/bizsim-pack/src/client/client.js`: regenerate client bundle via `pnpm build:client`.
- `tests/lib/cockpit/reachability.spec.mjs`: add `SettingsTab and ProcessTab render without throwing when settings or readiness is null`.
- 明确不做：不改变正常 `settings` 对象与非空 `p.readiness` 的 UI 渲染与交互；`tsc --strictNullChecks` 扩展留待 Wave 4。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: render degraded UI instead of crashing with `TypeError` when `settings` or `readiness` is `null`.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/reachability.spec.mjs`
- Compatibility: normal non-null settings and projection rendering remain unchanged; existing bilingual keys are reused (`settings.entryUnread`, `process.error`).
- Acceptance: `node --test tests/lib/cockpit/*.spec.mjs`, `pnpm backlog:prove-red BUG-243-client-surfaces-crash-on-null-settings-or-readiness`.

## Decomposition

- source_issue: `BUG-243-client-surfaces-crash-on-null-settings-or-readiness`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo bug fix covering the two null-deref crashes named in `BUG-243`.
- not_split_because: one card, same null-state rendering defect in client surfaces.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`
- seam: ui
- bounded question: Do `SettingsTab` and `ProcessTab` render safely without `TypeError` when `view.settings` or `p.readiness` is `null`?
- adjacent contracts: `useRunSettings` (`client/settings.mjs`), `buildProjection` (`cockpit/projection.mjs`), `client.js` bundle (`pnpm build:client`).
- evidence seam: `tests/lib/cockpit/reachability.spec.mjs`.
- not in scope: expanding `STRICT_FILES` (`Wave 4`); `actions.mjs` HTTP error parsing (`BUG-247`).
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/{settings,process}.mjs`
- discovery entry: `tests/lib/cockpit/reachability.spec.mjs`
- earliest capture layer: `tests/lib/cockpit/reachability.spec.mjs` (`spec`)
