# Proposal: resume-session-mode-truth

## Why

`BUG-1201`（source: e2e）：点「在新建对话中继续回答」后，`resumePendingCaseInChat` 新建的 blank lead session 被 `session/enter` bind 到 run，`deriveSessionMode` 把「blank + run-bound」判成 `readonly_viewer`，composer 被 `installReadOnlyViewerComposerLock` 锁住（`aria-disabled=true`）。draft 即使插入了也发不出去，只读横幅又给同一个按钮 → 循环。

## 可观察断言

- 入口: 案件列表 → 打开 `case-story-draft` → 点「在新建对话中继续回答」。
- 看到: 新会话的 composer 有 resume draft 且可编辑（`aria-disabled` 不再是 true）；「历史案件 · 只读复盘」横幅消失。
- 反例: 去掉 `isResumed` 传参，`tests/contracts/cockpit-view-model.spec.ts` 的 resumed 用例变红。

## What Changes

- `deriveSessionMode` 增加 `isResumed`：blank + run-bound 但已标记 resumed 的会话返回 `live_case`（可写）；`deriveCaseViewModel` 透传。
- `viewer-lock.ts`: `resumedSessions` 集合 + `markResumedSession`/`isResumedSession`（localStorage 持久化，store reset 清空）；resume 成功时标记；composer lock sync 传 `isResumed`。
- 三个 `deriveCaseViewModel` 调用点（ambient/brief/decision-studio）与 `canShowBlankIntake` 传 `isResumed`；`brief.tsx` 的 `isHistoricalDossier` 对 resumed 会话不再按 blank 判历史。
- 测试：`cockpit-view-model.spec.ts` 新增 resumed 用例；strict-context matrix 断言 resumed 标记。
- 明确不做：不改 Cases 打开的 transient viewer 只读语义；不改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: contract-conforming bugfix, `skip_specs: true`

## Impact

- Owner files: `packages/bizsim-pack/src/client/contract/{view-model,viewer-lock,intake-actions}.ts(x)`, `src/client/{ambient/ambient.tsx,decision/brief.tsx,decision/decision-studio.tsx}`, tests.
- Compatibility: 无 schema 变化；viewer 语义不变（无 isResumed 时仍 readonly_viewer）。
- Acceptance: view-model + strict-context tests; client suites; whole-client; page.

## Decomposition

- source_issue: `BUG-1201-resume-blank-session-locked-readonly`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract family — the resumed blank session must stay editable while a viewer stays locked.
- not_split_because: one rule (`isResumed`) across one deriveSessionMode predicate and its call sites.
- landing_order: 1 of 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/contract/view-model.ts`
- seam: ui
- bounded question: Does a resumed blank run-bound session stay editable instead of readonly_viewer?
- adjacent contracts: cockpit/ui session mode matrix
- evidence seam: `tests/contracts/cockpit-view-model.spec.ts`
- not in scope: viewer 语义、vendor/dsh
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/resume-session-mode-truth/`
- discovery entry: `_backlog/bugs/BUG-1201-resume-blank-session-locked-readonly.md`
- earliest capture layer: session-mode matrix spec (`tests/contracts/cockpit-view-model.spec.ts`)
