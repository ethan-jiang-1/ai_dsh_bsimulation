# Proposal: cases-pick-project-copy-and-recovery

## Why

On the empty-workspace onboarding view in `packages/bizsim-pack/src/client/surfaces/cases.mjs`, clicking the "Choose a project folder" (`cases.pickProject`) button sets `picking.busy = true`, renders `tr(t, 'new.submitting')` ("正在创建…" / "Creating…") instead of a directory-selection label, and awaits `props.pickProject()` with no timeout or unmount recovery. When `uiWorkspace.pickDirectory()` stalls without resolving/rejecting in pure Web or headless browser environments, the button stays permanently disabled.

## 可观察断言

- 入口: 在零已注册工作区的 `Cases` 页面点击「选择项目目录」/ "Choose a project folder"。
- 看到: 点击后立即显示双语 `cases.picking`（`正在选择目录…` / `Selecting folder…`）而非 `new.submitting`；若目录选择器在限定超时内未响应或抛错，按钮恢复可点击状态并显示清晰的 `cases.pickUnavailable` / 错误提示（点击取消返回 `null` 仍显示 `cases.pickCanceled`）。
- 反例: 恢复使用 `new.submitting` 或移除超时恢复后重跑 `tests/contracts/cockpit-cases-client.spec.mjs`，新增回归测试变红。

## What Changes

- Add bilingual dictionary keys `cases.picking` and `cases.pickUnavailable` to `dictionaries-zh.mjs` and `dictionaries-en.mjs`.
- Update `Cases` empty-workspace picker handler in `packages/bizsim-pack/src/client/surfaces/cases.mjs` to display `cases.picking`, track mount lifecycle and active sequence, guard against stalled `pickProject()` promises with a bounded `props.pickTimeoutMs ?? 10000` timer, and restore enabled state with `cases.pickUnavailable` / error details on stall or rejection.
- Rebuild `packages/bizsim-pack/src/client/client.js`.
- 明确不做：不改变桌面端 `uiWorkspace.pickDirectory()` 宿主实现或正常选目录创建工作区的写盘逻辑。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: require Cases empty-state project picker to show directory-selection copy and recover cleanly from stalled or failed pickers.

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: purely additive bilingual keys and bounded client timeout/unmount recovery; `null` cancel and success flows behave identically.
- Acceptance: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `pnpm backlog:prove-red BUG-299-cases-pick-project-stuck-creating-in-web`

## Decomposition

- source_issue: `BUG-299-cases-pick-project-stuck-creating-in-web`
- change_count: 1
- this_change: `cases-pick-project-copy-and-recovery`
- carried_issues: none
- why_this_many: one self-contained empty-state picker UI copy + timeout/unmount guard in `cases.mjs` and client dictionaries
- not_split_because: copy keys and timeout recovery share the exact click lifecycle in `Cases`
- landing_order: 7

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- seam: ui
- bounded question: Does clicking `cases.pickProject` show `cases.picking` and recover cleanly on stall timeout, `null` cancel, or rejection?
- adjacent contracts: `chooseProject`, `cases-client-surfaces`, bilingual dictionaries
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`
- not in scope: `vendor/dsh` host file-dialog IPC implementation
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/cases.mjs`
- discovery entry: Empty-workspace `Cases` view → "选择项目目录" / "Choose a project folder"
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs`
