# Proposal: cockpit-ui-022-intake-and-expert-hardening

## Why

Post-migration exploratory testing on DSH `0.2.2-rc.5` surfaced three defects in one client UI contract family (`cockpit/ui`, `packages/bizsim-pack/src/client/`):
1. **BUG-602 (P1, `0.2.2` regression)**: Under DSH `0.2.2`, `@deepseek-ai/dsh-tool-subagent` returns short names (`started subagent analyst-1` + `meta: { kind: 'activation', name: 'analyst-1' }`). `ExpertToolCard` only read `useSessions(...projectionsBySession...)` (ignoring live `useProjection('subagentCatalog')`), unconditionally fell back to the raw short name `analyst-1` when the catalog was absent/unhydrated (opening broken `dsh-resource://subagentchat/session/analyst-1?...` tabs), and failed to block `mode === 'external'`.
2. **BUG-603 (P2)**: `QuickstartDock`'s `hasExcelAttachment` flagged mixed attachments (`sample-bp.pdf` + `financials.xlsx`) with the standalone-Excel warning, overwriting the `材料已就位` cue even though a narrative business plan was present alongside the spreadsheet.
3. **BUG-606 (P2)**: On the blank Lead first screen, the primary upload card opened a folder-only OS picker (greyed-out `.pdf`/`.pptx` files) while the existing bilingual single-file hint (`intake.singleHint`) was unrendered dead copy, leaving users with a single PDF/PPT without visible guidance to drop the file or use `+ -> 文件`.

## 可观察断言

- 入口: DSH Web 客户端空白 Lead 首屏（`conversation.input.dock`）与 Live Expert Room 子代理卡片（`tool.view`）
- 看到: `ExpertToolCard` 优先从 `useProjection('subagentCatalog')` 解析 DSH `0.2.2` 短名到真实子会话 UUID（未解析或 `external` 时隐藏跳转，保留历史 UUID 回退）；`QuickstartDock` 在「PDF + Excel」混合附件时不误报单张 Excel 警告，并在空白首屏卡片下方渲染中英文 `intake.singleHint` 单文件指引与明确的文件夹卡片标题。
- 反例: 去掉 `tool-views.mjs` 对 `useProjection` 和短名未解析拦截、或去掉 `quickstart.mjs` 的混合叙述文档检查/单文件提示渲染，`dsh-whole-client.vitest.ts` 对应回归用例与 `pnpm backlog:prove-red` 立即转红。

## What Changes

- `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`: Read `useProjection('subagentCatalog')` before `projectionsBySession`, distinguish direct SessionId receipts (`meta.subagentId` / `started background subagent job <id>` / known `byId`) from DSH `0.2.2` short names (`meta.name` / `started subagent <name>`), hide inspect when unresolved or `mode === 'external'`.
- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`: Suppress `excelWarn` whenever a narrative plan document (`.pdf`/`.pptx`/`.docx`/`.md`/`.markdown`/`.txt`) or ready folder inbox is present alongside Excel; render `intake.singleHint` inside `QuickstartDock` empty guide.
- `packages/bizsim-pack/src/client/dictionaries-{zh,en}-intake.mjs`: Clarify Card 1 copy (`intake.v7.uploadTitle` / `intake.v7.uploadDesc`) so multi-file folder selection vs single-file drop/`+` is unambiguous in both Chinese and English.
- Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`.
- 明确不做：不修改 `vendor/dsh`；不通过假 DOM 点击触发 DSH 隐藏 `<input type="file">`（遵守 `R-042`）；不新增或更改 `openspec/specs/` 条款（全部严格遵循既有 `cockpit/ui` 契约）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: Backwards-compatible with DSH `0.2.1` legacy UUID subagent logs (`started background subagent job <id>`, `meta.subagentId`) and DSH `0.2.2` short-name activations (`started subagent <name>`, `meta.name`, `subagentCatalog` v3); zero new DSH APIs or bundle slots.
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` (3 new regressions), `cockpit-expert-onboarding.spec.mjs`, `cockpit-intake-concierge.spec.mjs`, `pnpm test:bilingual`, `pnpm test:page` (`dom-replay.mjs` 390px + 1280px), and per-card `pnpm backlog:prove-red` RED → GREEN.

## Decomposition

- source_issue: `BUG-602-expert-tool-card-short-name-fallback`
- change_count: 1
- this_change: none
- carried_issues: `BUG-603-quickstart-excel-warn-ignores-narrative-attachments`, `BUG-606-quickstart-single-file-pdf-ppt-affordance`
- why_this_many: one contract family (`cockpit/ui` client fail-closed input/projection state guards); 3 cards, 1 client bundle build and whole-client/DOM landing
- not_split_because: all three bugs live in `packages/bizsim-pack/src/client/`, rebuild the single `client/client.js` bundle, and verify on the same 66-plugin whole-client + Chrome DOM seam
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/`
- seam: ui
- bounded question: How do `ExpertToolCard` and `QuickstartDock` guard DSH `0.2.2` short-name subagent links, mixed narrative+Excel attachments, and single-file PDF/PPT guidance within DSH-native slots?
- adjacent contracts: `openspec/specs/cockpit/ui/spec.md`, `openspec/rejected/cockpit.md` (`R-038`, `R-042`, `R-043`)
- evidence seam: `tests/contracts/dsh-whole-client.vitest.ts` + `probes/e2e/dom-replay.mjs`
- not in scope: `vendor/dsh` edits, fake DOM clicks on hidden file inputs, host routes, or spec deltas
- triggered policies: UI/UX pre-merge verification contract (`docs/engineering/testing.md`)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/`
- discovery entry: `tests/contracts/dsh-whole-client.vitest.ts`
- earliest capture layer: whole-client vitest (`tests/contracts/dsh-whole-client.vitest.ts`) + real Chrome geometry (`probes/e2e/dom-replay.mjs`)
