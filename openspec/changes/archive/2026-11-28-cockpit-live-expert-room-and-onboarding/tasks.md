# Tasks

## 1. Red tests and contract alignment

- [x] 1.1 Create `tests/contracts/cockpit-expert-onboarding.spec.mjs` (registered in `tests/contracts/README.md`) covering `tool.call.toolview` (`analyst`/`critic`/`panelist`/`validator` lifecycle + navigation + no fabrication), 4-guard `QuickstartDock` (`conversation.input.dock`), path-scoped `CaseDocActions` (`sidebar.right.tab.document.actions`), and H1/H2 `briefDocument` highlighting; run `node --test` to observe RED first.

## 2. Client Live Expert Room, Quickstart, Doc Actions & Polish

- [x] 2.1 Add `DshTextShimmer` and `dshWriteClipboard` to `packages/bizsim-pack/src/client/dsh-primitives.mjs`; implement `surfaces/tool-views.mjs`, `surfaces/quickstart.mjs`, and `surfaces/doc-actions.mjs`; wire slot registrations, optional `remote` propagation (`enhancements.mjs`), and dispose resets into `registration.mjs` (preserving 19 `loadBundle()` exports and <= 400-line budgets).
- [x] 2.2 Add H1/H2 (`review_route`, `candidate_selection`, `candidate_disposition`, `H1`, `H2`) `bsim-section--highlight` in `surfaces/brief.mjs`, `.bsim-view--wide` bottom composer clearance & new slot CSS tokens in `studio-styles.mjs`, explicit `conflicting: 0` handling in `surfaces/charts.mjs`, and strict numeric input parsing in `what-if-calc.mjs`; add exact-parity `zh`/`en` dictionary entries.
- [x] 2.3 Register all new client modules in `packages/bizsim-pack/src/client/README.md`, update `docs/architecture/cockpit.md`, rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`, and update `checks/test/suite-census.json` via `pnpm test:census`.

## 3. Sighting, Falsifier & Final AC1..AC9 Closeout

- [x] 3.1 Run `pnpm openspec:check && pnpm test && pnpm verify` cleanly.
- [x] 3.2 Falsifier: weaken `QuickstartDock` non-Lead preset guard in `quickstart.mjs`, observe RED in `cockpit-expert-onboarding.spec.mjs`, then restore GREEN.
- [x] 3.3 Real entry: Capture light & dark 1280px CDP screenshots in isolated `DSH_HOME` across blank Lead `QuickstartDock` (verifying draft fill without submit and dismiss), `FINAL.md` `CaseDocActions` (verifying copy + back-to-brief), H1/H2 highlighted `Brief`, and bottom composer clearance on `Decision Studio`, visually inspecting every PNG.
- [x] 3.4 Independent read-only `research` subagent audit covering Change 3/3 + `AC1..AC9`, followed by `openspec:archive ... --close`, immediate `docs/reference/spec-trace.md` proof rows, commit, `export-dist`, `test:mutants --record-baseline`, and final green verification.

## Delivery Record

- 外部行为: 新增 `tool.call.toolview` 四角色 Live Expert Room 卡片（`analyst`/`critic`/`panelist`/`validator`、`DshTextShimmer` 实时态、`argsRaw` 安全解析、`subagentchat` 分屏与安全产出链接、仅从缓存读取 `panelist` 裁决）、空白 `Lead` 会话四重守卫可关闭 3 场景 `QuickstartDock`（`conversation.input.dock`，点击仅 `inputActions.setDraft` 不自动发送、显式非 `lead` preset 零渲染）、按 `/[/\\]runs[/\\]case-[^/\\]+[/\\]/` 严格过滤的 `CaseDocActions`（`sidebar.right.tab.document.actions`：紧凑不折行「简报」与 `FINAL.md`「一页纸」`writeClipboard` 复制），并落地 `review_route`/`candidate_selection`/`candidate_disposition` 待决态简报 `against`/`ask` 节高亮及宽屏 `Decision Studio` 底部 132px 悬浮输入留白。
- 影响面: `_backlog/issues/2026-11-28-bizsim-decision-studio-and-native-ux.md`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/client/client.js`, `docs/architecture/cockpit.md`, `checks/test/suite-census.json`, `tests/contracts/README.md`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- 验收面: L3
- 证据等级: controlled observation
- 实际跑了什么: `source tools/dev/env.sh && pnpm build:client && pnpm test:census`；`node --test tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/client-modules.spec.mjs`（87/87 PASS）；真实 DSH Web GUI 无头 Chromium CDP 端到端实跑与 6 张浅/暗 1280px 截图视觉核验；`pnpm openspec:check && pnpm test && pnpm verify`。
- 证据坐标: `runtime/e2e/change3-shots/{quickstart-light-1280,quickstart-dark-1280,brief-hitl-highlight-light-1280,doc-actions-final-light-1280,doc-actions-final-dark-1280,studio-bottom-clearance-light-1280}.png`（验证 `quickstartVisible: true`, `draftAfterPillLen: 45`, `hidOnDraft: true`, `dismissedOk: true`, `highlightCount: 2`, `docActionsButtons: ['简报', '一页纸']`, `copyBtnTextAfter: '已复制'`, `backToBriefOk: true`, `bottomClearance: '132px'`）。
- 先红检查: 新增 `tests/contracts/cockpit-expert-onboarding.spec.mjs` 实现前 `ERR_MODULE_NOT_FOUND` FAIL；弱化 `quickstart.mjs` 非 `lead` preset 守卫后 `cockpit-expert-onboarding.spec.mjs`（LINE 200）FAIL（`EXIT:1`），恢复后 5/5 PASS。
- 未执行的检查: none

## Deviation Register

- spec-trace-post-archive: `docs/reference/spec-trace.md` 的 3 条新增 REQUIREMENT proof rows 在 `pnpm openspec:archive --close` 合入主 spec 后立即补充并运行 `spec-trace.spec.mjs` 验证 | 遵循 `openspec/AGENTS.md`（未归档前主 spec 尚无新需求行） | `docs/reference/spec-trace.md`
