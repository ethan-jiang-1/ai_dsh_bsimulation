# Proposal: fix-intake-settings-watcher-and-cases-sync

## Why

The final cluster of 8 UX, host-bridge, and projection synchronization bugs causes silent state drift, broken directory picking in remote/Electron deployments, double-bordered inputs, stale case caches, and dead `depth: 0` file watchers:
1. `BUG-550`: `surfaces/settings.mjs` (`settingsEntryLabel`) reads uncommitted draft `view.settings` while typing in the `custom` field without `onKeyDown` (`Enter`) submission, prematurely displaying `"Settings · Custom"` / `"设置 · 自定义"` before `_run-settings.json` is written.
2. `BUG-558`: `packages/bizsim-pack/src/client/surfaces/settings.mjs` passes `className: 'bsim-input'` onto `DshInput` (`PRIMITIVES.Input` outer span) while `packages/bizsim-pack/src/client/shell.mjs` styles generic `.bsim-field input` with a second border and padding, overflowing the `32px` container.
3. `BUG-571`: `settings.mjs` (`saveSettings`) mutates `current.settings` optimistically without rolling back to `current.persisted` on `POST` failure, and `SettingsTab` renders `saveError` in muted `.bsim-note` without error styling or retry buttons on `POST`/`GET` failure.
4. `BUG-553`: `importFolderForSession` and `chooseProject` skip Electron's `globalThis.__DSH_DIRECTORY_PICKER__` bridge and treat `directory-picker/unavailable` (`browse` environments) as raw `'network'` English RPC errors instead of mapping cleanly to `'no-picker'`.
5. `BUG-561`: `importFolderForSession` enters `importing` only after `uiWorkspace.pickDirectory()` resolves, leaving folder import buttons unlocked/unlabelled during picker wait, permitting duplicate concurrent `pickDirectory()` calls, and lacking timeout recovery.
6. `BUG-568`: `cockpit/cases.mjs` (`briefMetaOf`) and `surfaces/ambient.mjs` (`callSummaryTag`) leak `brief.call.recommendation` onto `legacy` and `not_ready` runs in Cases rows and ambient chips.
7. `BUG-573`: `packages/bizsim-pack/src/client/store.mjs` (`useCases`) drops `run.recommendation` from `passiveBySession` entries and guards with `!passiveBySession[sid]`, keeping `noCase` / early seeded sessions permanently stale across refreshes.
8. `BUG-555`: `packages/bizsim-pack/src/client/enhancements.mjs` (`watchWorkspaceFiles`) watches `rec.cwd`, whereas `vendor/dsh` `fs-local` runs `chokidar` with `depth: 0`, so writes inside `<cwd>/runs/case-<slug>/**` never trigger `change` invalidation.

## 可观察断言

- 入口: 运行设置面板与左下角 `SettingsEntry`、文件夹导入按钮（工具栏与 `QuickstartDock`）、`Cases` 列表与环境槽位、`workspaceFiles.changes` 流监听。
- 看到: 未落盘自定义输入保持已落盘节奏标签且按 `Enter` 触发保存；自定义 `DshInput` 仅单层边框；`POST`/`GET` 失败回滚选择并带错误警示与重试按钮；Electron 优先本地桥接且 `browse` 环境清晰映射 `no-picker`；选目录期间按钮禁用显示等待并可超时恢复；`legacy`/`not_ready` 不泄露出推荐结论；`useCases` 携带 `recommendation` 并刷新 `noCase`/种子缓存；`watchWorkspaceFiles` 面向真实 `runPath` 层级监听以触发实时失效。
- 反例: 逆转任一修复，其 8 条永久回归测试（`BUG-550`, `BUG-553`, `BUG-555`, `BUG-558`, `BUG-561`, `BUG-568`, `BUG-571`, `BUG-573`）均立即红灯。

## What Changes

- Keep `settingsEntryLabel` backed by `view.persisted` whenever `persisted !== undefined` and add `Enter` key submit on non-empty `SettingsGroup` custom inputs (`packages/bizsim-pack/src/client/surfaces/settings.mjs`).
- Remove duplicate `bsim-input` class on `SettingsGroup`'s `DshInput` and scope `.bsim-field input.bsim-input` in `packages/bizsim-pack/src/client/shell.mjs` so native `PRIMITIVES.Input` avoids nested borders and overflow.
- Roll back `current.settings = current.persisted` (preserving `failedDraft` for one-click retry) on `POST /bizsim/run-settings` failure in `packages/bizsim-pack/src/client/settings.mjs`, and add `.bsim-state--error` notices + retry buttons (`settings.retry` in `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs` and `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`) on `saveError` and `error` in `packages/bizsim-pack/src/client/surfaces/settings.mjs`.
- Share `pickDirectoryFromHost` in `packages/bizsim-pack/src/client/helpers.mjs` across `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` and `packages/bizsim-pack/src/client/surfaces/actions.mjs` to prefer `globalThis.__DSH_DIRECTORY_PICKER__` and classify `directory-picker/unavailable` / `serves "browse"` as `'no-picker'`.
- Add `picking` status, concurrent click guard, generation-scoped timeout recovery (`pickTimeoutMs`), and idle reset on cancel in `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` plus disabled/progress feedback in `ImportFolderEntry` and `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`.
- Gate `recommendation` in `packages/bizsim-pack/src/cockpit/cases.mjs` (`briefMetaOf`) and `packages/bizsim-pack/src/client/surfaces/ambient.mjs` (`callSummaryTag`) to `ready` / `ready_with_gaps` (non-`legacy`) runs.
- Track seeded `passiveBySession` entries cleanly in `packages/bizsim-pack/src/client/store.mjs` (`useCases`) so refreshes update `noCase` / seeded slots with gated `recommendation` without downgrading full projections.
- Update `watchWorkspaceFiles` in `packages/bizsim-pack/src/client/enhancements.mjs` (backed by projection notification in `packages/bizsim-pack/src/client/store.mjs`) to attach `depth: 0` watchers directly on bound `runPath` and its artifact subdirs (`assessment`, `basis`, `scenarios`, `deliverables`, `panel`) rather than stopping at shallow `rec.cwd`.
- 明确不做：不修改 `vendor/dsh/`，不添加绕过 `runs` containment 的扫描路径（`R-045`），保持 browser-free 契约测试（`R-046`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`.
- Compatibility: Backwards compatible with direct unit mocks calling `settingsEntryLabel` without `persisted`, and keeps `workspaceFiles.changes` mock hooks working synchronously when `runPath` is absent.
- Acceptance: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `tests/contracts/cockpit-surface.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `pnpm test:client:whole`, and independent `invoke_subagent` review (`seam: state`).

## Decomposition

- source_issue: `BUG-573-passive-session-cache-drops-recommendation-and-never-refreshes`
- change_count: 1
- this_change: fix-intake-settings-watcher-and-cases-sync
- carried_issues: `BUG-550-settings-custom-unsaved-draft-lies-and-enter-nosave`, `BUG-553-pick-directory-breaks-on-browse-deployments-and-bypasses-electron`, `BUG-555-workspace-files-watcher-depth-0-never-fires-on-runs`, `BUG-558-settings-custom-dsh-input-double-border-and-overflow`, `BUG-561-intake-folder-import-no-picking-busy-state-or-timeout`, `BUG-568-cases-and-ambient-leak-verdicts-on-legacy-and-notready`, `BUG-571-settings-save-500-keeps-failed-radio-checked-no-rollback`
- why_this_many: All 8 bugs govern client state truth (settings disk sync, passive cache sync, ready gating), DSH native picker & Input primitives, and `depth: 0` workspace file watching.
- not_split_because: They cluster in the shared client store/settings/intake/cases runtime (`client.js`) and `cockpit/cases.mjs` without altering host specs or schemas.
- landing_order: 1) Add 8 RED tests across `cockpit-settings-client.spec.mjs`, `cockpit-intake-concierge.spec.mjs`, `cockpit-surface.spec.mjs`, and `cockpit-client.spec.mjs`; 2) implement minimal client & cases fixes and rebuild `client.js`; 3) verify GREEN, census, `prove-red` x8, independent subagent review, archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`
- seam: state
- bounded question: How do settings persistence, directory picking, passive/cases recommendation sync, and `depth: 0` file watchers maintain truthful UI state without optimistic lies or silent staleness?
- adjacent contracts: `cockpit/ui::Cases hub lists, groups, previews, and opens cases read-only`, `cockpit/projection::Run settings validate, serialize, persist per workspace, and resolve to posture`
- evidence seam: Settings client contracts (`cockpit-settings-client.spec.mjs`), folder intake suite (`cockpit-intake-concierge.spec.mjs`), ambient/cases surface specs (`cockpit-surface.spec.mjs`, `cockpit-cases.e2e.mjs`), watcher & bundle checks (`cockpit-client.spec.mjs`, `dsh-whole-client.vitest.ts`)
- not in scope: Modifying `vendor/dsh/`, custom recursive directory polling (`R-037`), or scanning arbitrary workspace directories (`R-045`)
- triggered policies: openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/fix-intake-settings-watcher-and-cases-sync`
- discovery entry: `_backlog/bugs/BUG-573-passive-session-cache-drops-recommendation-and-never-refreshes.md`
- earliest capture layer: `tests/contracts/cockpit-settings-client.spec.mjs` + `tests/contracts/cockpit-intake-concierge.spec.mjs` + `tests/contracts/cockpit-surface.spec.mjs` + `tests/contracts/cockpit-client.spec.mjs`
