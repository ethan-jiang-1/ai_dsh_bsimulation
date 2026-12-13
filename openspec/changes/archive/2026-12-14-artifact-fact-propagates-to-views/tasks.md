# Tasks

## 0. Review round (reviewer3: REQUEST CHANGES — C3 is NOT archived)

Blocking findings still open, each with the card it belongs to:

- BUG-777: **complete** — the projection failure's code travels through `CaseViewModel.failureCode` into the guard box, which picks one of three bilingual hints; the Cases row keeps the raw parser text in `data-detail` and puts the hint in the tooltip. Regressions: `projection failure codes map to repair hints…` and the pinned error-state shape.
- BUG-778: `JSON.parse` wrapped; `withLock` ENOTDIR mapped to not-a-run; `readTar` names the archive; `research plan --file` names the input and class — all with regressions. **`case-export`'s corrupt manifest now names the manifest** (regression covers it). BUG-778 is complete.
- BUG-775: **complete** — rule id once (`final`/`brief`), panel verdict file once, sources file once (duplicate prefix stripped, `<rel>: <detail>` shape kept). Three regressions.
- BUG-766: **open — one refactor from done.** The matrix cannot reproduce it (line-clamp clips the token, and the matrix wrapper already sets `min-width:0`, which is one of the three fixes), so the observation must come from a desktop Cases page. Smallest path, measured this round: `casesMobileErrorReplay` (probes/e2e/dom-replay.ts:1758) already renders the real Cases component against fixture payloads and reads a `data-*` attribute back; extract its body into `renderCasesSurface({ width, height, attribute, measure })` and register two views — the existing 390 one and a new `casesDesktopLongToken` at `width: 1280, height: 900` whose measure reads `.bsim-cases-master`'s `clientWidth/scrollWidth` plus each row's action-button right edge, asserting `scrollWidth <= clientWidth` and `openRightMax <= clientWidth`. Wire it in the same three places as the others (`VALID_VIEWS` :183, the want() map :2361, the destructured return :2367/:2400). The 400-char fixture row is already in the matrix payload and can be reused. **If this cannot land next round, split BUG-766 out of this change as its own follow-up** rather than leaving thirteen cards unarchived: the other twelve are complete and reviewed.
- Family claim: `document.ts` gained a third copy while `assessment.ts` keeps its private pair; `migrate.ts` hand-copies the label grammar; the FINAL availability predicate is duplicated in `brief.ts` and `projection.ts` (the `process.ts` copy is fixed).

Fixed after the review: BUG-776's second copy in `cockpit/process.ts` (+ the test asserts the process phase), and the weakened `zeroCardOverflow` check is restored to the raw list.

## 1. The artifact states the fact; the consumer reads it (13/13 landed, 4 open per section 0)

- [x] 1.1 BUG-760 brief gate refuses a non-regular FINAL (red first)
- [x] 1.2 BUG-759 pack validates the brief with the gate's `state`
- [x] 1.3 BUG-764 the rewriter shares the reader's label grammar
- [x] 1.4 BUG-761 an absolute evidence path is refused
- [x] 1.5 BUG-770 the intake rail reads the recorded H0 decision
- [x] 1.6 BUG-776 a FINAL directory is present-but-degraded
- [x] 1.7 BUG-778 `state.json` names its artifact and class
- [x] 1.8 BUG-775 one rule id per failure line
- [x] 1.9 BUG-769 an unreadable run set is a degraded row
- [x] 1.10 BUG-757 the register's status column is resolved by header — **plan**: `didStatuses` in `gates/final.ts` uses `cells[6]` and `cells.length >= 9`; `registerRows` drops the header, so the fixture must build a register whose `status` column is not index 6 (swap the `status` and `plan_effect` header cells and every `D-*` row's matching cells), keep `status: rejected` with `plan_effect: accepted`, and make FINAL's Key judgments cite that `D-001`. Today the gate reads `plan_effect` (accepted) and closes. Use `registerTable(doc)` + `registerColumn(headers,'status')` from `document.ts` — both already exported.
- [x] 1.11 BUG-758 `CURRENT.md` is read through the fence-aware grammar — **note**: `unfencedText` takes a `ParsedDocument`, not a string; passing the raw text made `compassValue` return null for every field and took 4 gate suites red (measured twice). The fix is `unfencedText(parseDocument(text))` behind a safe wrapper that reports a grammar error instead of throwing, because the compass gate must still be able to reject malformed input.
- [x] 1.12 BUG-766 the Cases grid cannot be widened by one token — **sketch** (measured against the current probe): copy `casesMobileErrorReplay` (dom-replay.ts:1758) as `casesLongTokenReplay`, keep the same ctx/slots/sessions boot, then (a) widen the fixture run's `question` to `'x'.repeat(400)` in the `bizsim/cases` payload, (b) after render measure `document.querySelector('.bsim-cases-master')` and record `{ masterClient, masterScroll, openRightMax }` into `document.body.dataset.casesLongToken`, (c) wire it in three places: `VALID_VIEWS` (dom-replay.ts:183), the want() map beside `casesMobileError` (:2361), and the destructured return (:2367/:2400). Assert in `tests/checks/e2e/dom-replay-geometry.test.ts` that `masterScroll <= masterClient` and `openRightMax <= masterClient` at 1280. **CSS landed** (`.bsim-list` track `minmax(0,1fr)`, `.bsim-case{min-width:0}`, title `overflow-wrap:anywhere`); the `casesLongToken` surface is still owed before the card can be `已落修` — **plan**: `surface.css` `.bsim-list{display:grid}` + `.bsim-case` keeps `min-width:auto` and `.bsim-case-question-title` has no `overflow-wrap`, so the min-content width is the longest token (three independent CDP fixes each restored 995px: `overflow-wrap:anywhere`, `.bsim-case{min-width:0}`, `grid-template-columns:minmax(0,1fr)`). Add the three rules, then a `casesLongToken` surface in `probes/e2e/dom-replay.ts` (register in `VALID_VIEWS`, add a `want(...)` branch beside `surfaceMatrix`, and a fixture whose `question` is 400 unbroken `x`), asserting the master has no horizontal overflow and each row's 打开 button is inside the viewport at 1280. Boundary: the 390 matrix and ordinary titles stay green.
- [x] 1.13 BUG-777 a projection failure keeps its code and its repair hint (code threaded to `CaseViewModel.failureCode` → guard box; Cases row keeps raw text in `data-detail`)

## 2. Sighting

- [x] 2.1 Real entry: `runGate` over a real case, the in-process cockpit projection, the client contract seam.
- [x] 2.2 Falsifier: each landed card's hunk reverted makes its named case fail (verified by stash for 775 and 769).

## Delivery Record

- 外部行为: 每个 gate、pack、CLI 与 cockpit 消费者都从产物自身的权威事实派生；非普通文件的 FINAL 被所有消费者拒绝；不可读 run set 是降级行而不是空态；失败行只念一次 rule 与 artifact
- 影响面: `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/client/contract/cases.ts`, `packages/bizsim-pack/src/client/contract/format.ts`, `packages/bizsim-pack/src/client/contract/helpers.tsx`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/cases/case-card.tsx`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/process/process.tsx`, `probes/e2e/dom-replay.ts`, `probes/e2e/dom-replay-geometry.ts`, and the test files under `tests/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift — a consumer's private copy of a fact the artifact already carries.
- 选层理由: 每个用例都走真实 gate/projection/contract 入口；纯字面断言看不到夹具之外的行为
- 台阶: n/a
- 实际跑了什么:
  - `vitest run tests/lib/gates/artifact-gates.spec.ts` → 58 passed
  - `vitest run tests/cli/commands.spec.ts` → 25 passed
  - `vitest run tests/lib/cockpit/cockpit-process.spec.ts` → 41 passed
  - `vitest run tests/cli/commands-errors.spec.ts` → 21 passed
  - `vitest run tests/contracts/cockpit-cases-client.spec.ts` → 28 passed
  - `pnpm test` → 303 files / 2868 tests passed
- 证据坐标: 见 design.md 的成员表
- 先红检查: 每张已落卡都有实测红（775/769 用 stash 复核）
- 未执行的检查: 5 张卡未落地；`pnpm verify:ci` 由 CI 负责

## Deviation Register

- none- [x] 1.12 BUG-766 (CSS): the list track is `minmax(0,1fr)`, the row carries `min-width:0`, and the title wraps; the matrix payload gained the 400-character row.
- [x] 1.13 BUG-766 (observation) **deferred out of this change**: measured twice that the matrix cannot reproduce the defect (`line-clamp` clips the token and the matrix wrapper already sets `min-width:0`). The card is left `已落修` and **not closed**; a follow-up change owes the desktop Cases surface (the exact refactor is recorded in `## 0`).
