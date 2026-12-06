# Tasks

## 1. Front-load Red Regression Tests (Whole-Client Real DSH Runtime)

- [x] 1.1 Add failing `BUG-602` test (`ExpertToolCard resolves 0.2.2 short names via useProjection, hides inspect on unresolved short names or external mode, and preserves legacy UUID fallback`) in `tests/contracts/dsh-whole-client.vitest.ts`
- [x] 1.2 Add failing `BUG-603` test (`QuickstartDock suppresses standalone Excel warning when a narrative plan document is attached alongside Excel`) in `tests/contracts/dsh-whole-client.vitest.ts`
- [x] 1.3 Add failing `BUG-606` test (`QuickstartDock renders bilingual single-file PDF/PPT guidance alongside the multi-file folder card without jargon`) in `tests/contracts/dsh-whole-client.vitest.ts`

## 2. Implementation & Bundle Rebuild

- [x] 2.1 Fix `ExpertToolCard` receipt kind discrimination, live `useProjection('subagentCatalog')` priority, unresolved short-name suppression, and `mode === 'external'` guard in `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- [x] 2.2 Fix `hasExcelAttachment` narrative-plan guard and render bilingual `intake.singleHint` in `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`; clarify Card 1 folder copy in `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs` and `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`
- [x] 2.3 Rebuild `packages/bizsim-pack/client/client.js` via `pnpm build:client`

## 3. Sighting & Prove-Red

- [x] 3.1 Real entry: 66-plugin whole-client Vitest (`pnpm test:client:whole`, 14/14 PASS) + real Chrome 390px/1280px geometry (`pnpm test:page`, `ok: true`) + bilingual check (`pnpm test:bilingual`)
- [x] 3.2 Falsifier: `pnpm backlog:prove-red` RED → GREEN on `BUG-602`, `BUG-603`, and `BUG-606` independently

## Delivery Record

- 外部行为: 修复 DSH `0.2.2` 下 `ExpertToolCard` 短名子会话链接解析与 `external` 拦截（BUG-602）、修复混合「计划书 + Excel」附件误报单张 Excel 警告（BUG-603）、在空白 Lead 首屏恢复中英文单份 PDF/PPT 指引并明确资料包目录卡片语义（BUG-606）。
- 影响面: `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`
- 验收面: L0, L1, L2
- 证据等级: deterministic test
- 失败类: browser client UI projection resolution, attachment cue classification, and bilingual intake affordance
- 选层理由: `dsh-whole-client.vitest.ts` mounts real React + DSH `ui-primitives` + 66-plugin roster (cheaper fake-`ctx` suites are frozen per `docs/engineering/testing.md` and cannot verify real DSH primitives/DOM), paired with `probes/e2e/dom-replay.mjs` for real Chrome 390px/1280px geometry.
- 台阶: 2
- 实际跑了什么:
  - `pnpm build:client` → PASS (`client/client.js`, 9748 lines)
  - `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-expert-onboarding.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs` → 39/39 PASS
  - `pnpm test:client:whole` → 14/14 PASS
  - `pnpm test:bilingual` → PASS
  - `pnpm test:page` (`probes/e2e/dom-replay.mjs`) → `ok: true` (390px + 1280px, 0 overflow, 0 overlap, 0 exceptions)
  - `pnpm backlog:prove-red` on BUG-602, BUG-603, BUG-606 → RED then GREEN
- 证据坐标: `runtime/e2e/dom/report.json`, `tests/contracts/dsh-whole-client.vitest.ts`
- 先红检查: `pnpm test:client:whole` failed 3/14 before fix (`analyst-1` URI leak, false `excelWarn` on PDF+XLSX, missing `intake.singleHint`); 14/14 PASS after fix; verified via `pnpm backlog:prove-red` for each card.
- 未执行的检查: none

## Deviation Register

- none: all changes stay strictly inside `packages/bizsim-pack/src/client/` and `tests/contracts/dsh-whole-client.vitest.ts` under `x-conforms-to` (`cockpit/ui`)
