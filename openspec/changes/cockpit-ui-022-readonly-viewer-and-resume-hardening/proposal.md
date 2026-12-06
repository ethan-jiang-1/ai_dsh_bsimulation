# Proposal: cockpit-ui-022-readonly-viewer-and-resume-hardening

## Why

Round 2 live exploratory testing against DSH `0.2.2-rc.5` uncovered four related P1 UI/UX defects in the read-only case viewer, Cases preview pane, and pending-HITL resume flow (`BUG-611`, `BUG-612`, `BUG-613`, `BUG-616`):

1. **BUG-611 (P1, read-only composer lock stale locale)**: `installReadOnlyViewerComposerLock` does not subscribe to `ctx.locale`, leaving the locked read-only composer placeholder frozen in the previous language after a live `zh <-> en` locale switch.
2. **BUG-612 (P1, readonly Decision Studio active chat CTAs)**: `DecisionView` / `decisionDocument` leaves `inputActions` unmasked and renders active chat CTAs (`带参数回对话追问`, `回到对话拍板 →`) and `"在下方对话框中回复即可拍板"` on `readonly` viewers.
3. **BUG-613 (P1, Cases detail & readonly Brief composer copy)**: `CaseDetailPane` omits `readonly: true` and `briefDocument` ignores `props.readonly || ask.recorded` on `AskOptions` footnote, displaying contradictory `"在对话里回答；这里只读"` and dead `"请回到左侧对话区拍板 →"` inside Cases Hub preview and read-only viewers.
4. **BUG-616 (P1, resume-pending draft raw enum / colon / ideaOnly cue)**: `resumePendingCaseInChat` interpolates raw English HITL enums (`candidate_disposition`) with a dangling trailing colon when `hitl.question` is absent, and `QuickstartDock` triggers the misleading `"还没写文档也没关系"` (`ideaOnly`) banner on the pre-filled resume draft.

## 可观察断言

- 入口: DSH `0.2.2` Web 客户端只读案件查看会话（`composer.block`、`DecisionView`、`BriefTab`）、历史案件详情抽屉（`CaseDetailPane`）与「在新建对话中继续回答」预填新建对话入口（`QuickstartDock`）
- 看到: 只读查看会话实时切换 `zh <-> en` 时，锁定态输入框提示立即刷新为新语言；只读 `DecisionView` 屏蔽 `inputActions` 与所有“回对话追问/拍板”激活态文案；`CaseDetailPane` 与只读 `Brief` 不再显示“在对话里回答”或“请回到左侧对话区拍板”；点击继续回答后预填草稿使用本地化环节名、无空问号尾部悬空冒号且不误触发“还没写文档也没关系”提示。
- 反例: 撤回 `viewer-lock.mjs`、`decision-studio.mjs`、`cases.mjs`、`brief.mjs`、`ambient.mjs` 或 `quickstart.mjs` 对应修复后，`tests/contracts/dsh-whole-client.vitest.ts` 对应四条回归用例与 `pnpm backlog:prove-red` 立即转红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`:
  - Subscribe `installReadOnlyViewerComposerLock` to `ctx.locale.subscribe(sync)` and unsubscribe cleanly on `dispose()`.
  - Localize `hitl.type` via `tr(translate, 'hitl.' + hitlType, hitlType)` and strip trailing `[:\uFF1A]\s*$` when `question` is empty in `resumePendingCaseInChat`.
- `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`:
  - Mask `inputActions: isBlankViewer ? null : props.inputActions` in `DecisionView`.
  - Gate `canChat` on `!props.readonly` and `AskOptions` footnote on `!props.readonly && !ask.recorded` in `decisionDocument`, and forward resolved ask question to `resumePendingCaseInChat`.
- `packages/bizsim-pack/src/client/surfaces/cases.mjs` & `packages/bizsim-pack/src/client/surfaces/brief.mjs`:
  - Pass `readonly: true` from `CaseDetailPane` into `briefNotReady` and `briefDocument`.
  - Gate `briefDocument`'s `AskOptions` footnote on `!props.readonly && !ask.recorded`, and forward resolved ask question to `resumePendingCaseInChat` (also in `ambient.mjs`).
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`:
  - Suppress `intake.cue.ideaOnly` in `QuickstartDock` when the draft matches an existing case run path (`runs/<slug>`).
- Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and add 4 permanent regressions in `tests/contracts/dsh-whole-client.vitest.ts`.
- 明确不做：不修改 `vendor/dsh`（守 `R-001`）；不在字典外写字面量 CJK 或引入硬编码色值/CSS 脆弱选择器（守 `R-042`、`CHARTER.md` §10）；不修改 `openspec/specs/` 条款（严格遵循既有 `cockpit/ui` 隔离与只读契约）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: Pure client-side surface fixes with zero new DSH APIs, zero bundle slot changes, and clean Cordis `dispose()` teardown.
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` (4 new regressions), `tests/contracts/cockpit-*.spec.mjs`, live Chrome re-verification, and per-card `pnpm backlog:prove-red` RED → GREEN.

## Decomposition

- source_issue: `BUG-611-readonly-viewer-lock-stale-locale`
- change_count: 1
- this_change: none
- carried_issues: `BUG-612-readonly-decision-studio-active-chat-ctas`, `BUG-613-cases-detail-and-readonly-brief-composer-copy`, `BUG-616-resume-pending-draft-raw-enum-colon-and-idea-cue`
- why_this_many: one contract family (`cockpit/ui` read-only viewer isolation & pending-HITL resume flow across `viewer-lock` / `decision-studio` / `cases` / `brief` / `quickstart`); 4 cards, 1 client bundle landing
- not_split_because: all four bugs share the read-only viewer & resume-pending-case handoff boundary, rebuild the single `client/client.js` bundle, and verify on the same 66-plugin whole-client harness
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`
- seam: ui
- bounded question: How do read-only viewers, Cases detail preview, and the pending-HITL resume handoff preserve locale reactivity, read-only truthfulness, and clean localized drafts without leaking active-chat CTAs or triggering new-case idea cues?
- adjacent contracts: `openspec/specs/cockpit/ui/spec.md`, `openspec/rejected/cockpit.md` (`R-040`, `R-042`, `R-043`), `openspec/rejected/platform.md` (`R-001`)
- evidence seam: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-*.spec.mjs` + live Chrome re-verification
- not in scope: `vendor/dsh` edits, stylesheet host-chrome changes, Cases filter/Escape or Hero settings truthfulness (tracked in Cluster 2B), or spec deltas
- triggered policies: UI/UX pre-merge verification contract (`docs/engineering/testing.md`)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`
- discovery entry: Round 2 live DSH `0.2.2-rc.5` Chrome exploratory testing (read-only viewer, Cases Hub, locale switch, resume-in-chat flow)
- earliest capture layer: whole-client vitest (`tests/contracts/dsh-whole-client.vitest.ts`)
