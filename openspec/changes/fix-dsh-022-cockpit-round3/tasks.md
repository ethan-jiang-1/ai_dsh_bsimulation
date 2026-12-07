# Tasks

## 1. Host isolation & OpenCase cleanup (BUG-630 .. BUG-632)

- [ ] 1.1 Track `mode: 'view'` sessions in `workspace.mjs`, skip view/blank startup warnings in `session-link.mjs`, and read DSH 0.2.2 `projections.values.workingDirectory` (`tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`)
- [ ] 1.2 Archive abandoned newly created blank sessions on `/bizsim/session/enter` failure or supersede in `actions.mjs` (`tests/contracts/dsh-whole-client.vitest.ts`)

## 2. Cases Hub errors, empty state & doc links (BUG-633 .. BUG-636)

- [ ] 2.1 Render responsive `openError` in `CaseDetailPane` (`surfaces/cases.mjs`, `shell.mjs`) and verify in Vitest + real Chrome `390×820` (`probes/e2e/dom-replay.mjs`)
- [ ] 2.2 Isolate `row.error` in `groupCases`/`filterItems`, share `unreadableRowHint`, avoid HTTP 400 projection in `CaseDetailPane` (`cases.mjs`, `surfaces/case-card.mjs`, `surfaces/cases.mjs`, `dictionaries-{zh,en}.mjs`)
- [ ] 2.3 Fix 0-case custom workspace empty state (`cases.startFirst`, single primary CTA, suppress spurious `cases.notRun`) and route `CaseDetailPane` doc links through `openWithDoc` first (`surfaces/cases.mjs`)

## 3. Compact popovers, settings, a11y, readonly hero & session scoping (BUG-637 .. BUG-641)

- [ ] 3.1 Float compact `CaseDocActions` status feedback and clamp menu/status inside narrow viewport/clip ancestors (`surfaces/doc-actions.mjs`, `studio-styles.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`)
- [ ] 3.2 Revert abandoned empty `custom` drafts on `SettingsTab` unmount (`settings.mjs`, `surfaces/settings.mjs`) and eliminate nested `<button>` inside `<label>` in `WhatIfLab` (`surfaces/decision-studio.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`)
- [ ] 3.3 Hide new-sim `hero.subtitle` and use device-neutral `ambient.readonlyHint` in readonly viewers (`helpers.mjs`, `registration.mjs`, `shell.mjs`, `dictionaries-{zh,en}-intake.mjs`), and scope `retainDecisionView`/`useDecisionViewActive` per `sessionId` (`store.mjs`, `decision-studio.mjs`, `ambient.mjs`)

## 4. Red→Green proof, live DSH 0.2.2 verification & settlement

- [ ] 4.1 Rebuild `packages/bizsim-pack/client/client.js`, verify `pnpm backlog:prove-red` RED→GREEN for all 12 bugs (`BUG-630`..`BUG-641`), and re-verify live on DSH `0.2.2-rc.5` via CDP
- [ ] 4.2 Run full gate suite (`openspec:check`, `verify --strict-warnings`, `test`, `test:client:whole`, `test:page`, `test:bilingual`, `test:coverage`, `check:baseline-guard`) before archival

## Delivery Record

- 外部行为: 修复 DSH `0.2.2-rc.5` 第三轮探索性测试发现的全部 12 项 P0/P1 UI/UX 与会话生命周期隔离缺陷（`BUG-630`–`BUG-641`），恢复既有 `cockpit/ui` 与 `cockpit/projection` 契约。
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/host/session-link.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/case-card.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/client/client.js`, `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, controlled observation
- 失败类: session lifecycle isolation, projection observation drift, responsive 390px layout & popover clipping, form draft state leak, a11y label semantics, global refcount bleed
- 选层理由: 宿主绑定缺陷在 host `.spec.mjs`（最底层真实 Seam，比整站 E2E 更早捕获）直验；DOM 结构语义在 SSR parity `.spec.mjs` 捕获；完整 Cordis 客户端交互与状态流在 `dsh-whole-client.vitest.ts`（66-plugin real runtime）捕获；390px 像素溢出与视口裁剪在无头 Chromium `probes/e2e/dom-replay.mjs` 实测，最后辅以实时 DSH `0.2.2-rc.5` CDP 复验。
- 台阶: 2 行为 spec, 4 REAL composition, 5 组装转录
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/host/host-session-link.spec.mjs tests/lib/host/host-workspace.spec.mjs` & `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts tests/contracts/dsh-whole-client.vitest.ts` for Cluster 1 (`BUG-630`..`BUG-632`); Tasks 2–4 running now
- 证据坐标: `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/cockpit-surface-parity.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `probes/e2e/dom-replay.mjs`
- 先红检查: `BUG-630..632` reverse diffs confirmed red before fix (`host-session-link.spec.mjs`, `host-workspace.spec.mjs`, `dsh-whole-client.vitest.ts`); full 12/12 `pnpm backlog:prove-red` scheduled in Task 4.1
- 未执行的检查: `pnpm test`, `pnpm verify --strict-warnings`, `pnpm test:page`, `pnpm test:bilingual`, `pnpm test:coverage`, `pnpm backlog:prove-red` (Task 4)

## Deviation Register

- none: all 12 P0/P1 defects are consolidated into this single contract-conforming change per user guidance
