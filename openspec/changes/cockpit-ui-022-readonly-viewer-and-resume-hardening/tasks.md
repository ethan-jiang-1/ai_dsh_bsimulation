# Tasks

## 1. Red regressions first (`tests/contracts/dsh-whole-client.vitest.ts`)

- [x] 1.1 Add red regression for BUG-611: `installReadOnlyViewerComposerLock updates conversation.blocks reason immediately on live locale switch`.
- [x] 1.2 Add red regression for BUG-612: `DecisionView masks composer draft CTAs and answer-in-composer copy on readonly viewers while preserving resume CTA`.
- [x] 1.3 Add red regression for BUG-613: `CaseDetailPane and readonly Brief hide contradictory chat-composer guidance while keeping live Brief guidance intact`.
- [x] 1.4 Add red regression for BUG-616: `resumePendingCaseInChat localizes HITL checkpoint without dangling colon and QuickstartDock suppresses idea-only cue on resume drafts`.

## 2. Implementation & bundle rebuild

- [x] 2.1 Subscribe `installReadOnlyViewerComposerLock` to `ctx.locale.subscribe(sync)` with cleanup on `dispose()` (`viewer-lock.mjs`).
- [x] 2.2 Mask `inputActions`, `canChat`, and `AskOptions` footnote on `readonly` viewers in `decision-studio.mjs`.
- [x] 2.3 Pass `readonly: true` in `CaseDetailPane` (`cases.mjs`) and mask `brief.answer` footnote on `readonly || ask.recorded` in `brief.mjs`.
- [x] 2.4 Localize HITL label & strip dangling empty colon in `resumePendingCaseInChat` (`viewer-lock.mjs`), forward resolved question from `ambient.mjs`/`brief.mjs`/`decision-studio.mjs`, and suppress `intake.cue.ideaOnly` on resume drafts in `quickstart.mjs`.
- [x] 2.5 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client` and verify all 4 regressions turn green.

## 3. Sighting

- [x] 3.1 Real entry: verify in live headless Chrome on DSH `0.2.2-rc.5` (a) switching `zh -> en` on a read-only viewer updates the locked composer placeholder to English, (b) Cases Hub preview & read-only Brief hide contradictory chat-composer guidance, and (c) clicking `在新建对话中继续回答` on `case-h2` produces a localized draft with zero dangling colon and zero `ideaOnly` cue.
- [x] 3.2 Falsifier: run `pnpm backlog:prove-red` RED → GREEN for BUG-611, BUG-612, BUG-613, and BUG-616.

## Delivery Record

- 外部行为: 修复只读复盘与续接流的四项 P1 缺陷：(1) `installReadOnlyViewerComposerLock` 订阅 `ctx.locale` 在实时切换语言时即时刷新锁定提示；(2) `DecisionView`/`decisionDocument` 在 `readonly` 视图屏蔽无法发送的聊天入口与输入框指引并保留续接按钮；(3) `CaseDetailPane` 与只读/已记录 `briefDocument` 屏蔽矛盾的「在对话里回答」与死文案「请回到左侧对话区拍板 →」；(4) `resumePendingCaseInChat` 本地化 HITL 节点名、补齐待决问题并消除空问题悬空冒号，同时 `QuickstartDock` 对续接草稿抑制 `ideaOnly` 提示。
- 影响面: `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: readonly viewer state consistency, locale sync, and resume UX
- 选层理由: `tests/contracts/dsh-whole-client.vitest.ts` mounts the real 66-plugin DSH `0.2.2` client roster (`TestClient.start` + `ctx.locale` + `conversation.blocks`) plus real client surfaces in-process, directly exercising the broken seams without flaky browser harnesses; live Chrome re-verification confirms real end-to-end UX.
- 台阶: 4 (REAL composition) + 2 (behaviour spec)
- 实际跑了什么: `pnpm build:client`, `pnpm typecheck`, `node checks/test/run-whole-client.mjs` (Cluster 2A 4/4 passed), `node --test tests/contracts/cockpit-*.spec.mjs` (267/267 passed), `pnpm backlog:prove-red` x4, live Chrome post-fix check
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts` (4 new Cluster 2A tests)
- 先红检查: 4/4 Cluster 2A tests failed RED before edits (`BUG-611`: stale zh block reason after `setLocale('en')`; `BUG-612`: `带参数回对话追问` leaked on readonly `DecisionView`; `BUG-613`: `在对话里回答；这里只读` leaked in `CaseDetailPane`; `BUG-616`: raw `candidate_disposition：` leaked in resume draft), then 4/4 passed GREEN after fix and `pnpm backlog:prove-red` x4 verified RED→GREEN.
- 未执行的检查: none

## Deviation Register

- none
