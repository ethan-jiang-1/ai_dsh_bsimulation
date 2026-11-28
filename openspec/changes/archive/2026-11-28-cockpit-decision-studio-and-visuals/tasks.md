# Tasks

## 1. Red tests and contract alignment

- [x] 1.1 Create `tests/contracts/cockpit-studio.spec.mjs` and update `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, and `tests/contracts/cockpit-cases-client.spec.mjs` with failing tests for `detail=studio`, `what-if-calc.mjs` vs `calc.mjs` isomorphism, SVG tornado/panel/HoverCard/`WhatIfLab` studio rendering, flat `Cases` rows with verdict badge, 2-col `Settings` card grid, and slim right-pane `Brief` `EvidenceCoverageBar`; run `node --test` to observe RED first.

## 2. Backend studio projection & cases enrichment

- [x] 2.1 Implement read-only `packages/bizsim-pack/src/cockpit/studio.mjs` (`buildStudioDetail`), wire `detail=studio` into `packages/bizsim-pack/src/cockpit/routes.mjs`, and include `recommendation` in `packages/bizsim-pack/src/cockpit/cases.mjs`.

## 3. Client Decision Studio, What-If & UX alignment

- [x] 3.1 Implement `packages/bizsim-pack/src/client/studio-store.mjs`, `what-if-calc.mjs`, `studio-styles.mjs`, `surfaces/charts.mjs`, and `surfaces/decision-studio.mjs`, plus updates to `dsh-primitives.mjs`, `shell.mjs`, `surfaces/{brief,cases,settings}.mjs`, `registration.mjs`, and `dictionaries-{zh,en}.mjs` (keeping every `.mjs` <= 400 lines, zero hex, zero literal `runs/`, exact key parity).
- [x] 3.2 Register new modules in `packages/bizsim-pack/src/client/README.md`, update `docs/architecture/cockpit.md`, run `pnpm build:client` and `pnpm test:census`.

## 4. Sighting, Falsifier & Gates

- [x] 4.1 Run `pnpm openspec:check && pnpm test && pnpm verify` and verify zero failures.
- [x] 4.2 Real entry: Seed a multi-artifact realistic case in isolated `DSH_HOME`, open a real bound session in DSH Web GUI via CDP to capture light & dark screenshots at 1280px and 960px across `Cases`, active `Decision Studio` (testing live What-If slider & draft-only chat return), slim `Brief`, and 2-col `Settings`, and inspect every PNG side-by-side against `runtime/e2e/proto-compare/`.
- [x] 4.3 Falsifier: temporarily perturb one `WHAT_IF_FORMULAS` coefficient in `what-if-calc.mjs`, run `node --test tests/contracts/cockpit-studio.spec.mjs` to observe RED, then restore and verify GREEN.
- [x] 4.4 Independent read-only `research` subagent audit before archiving `2/3` (without `--close`), then update `docs/reference/spec-trace.md` immediately post-archive.

## Delivery Record

- 外部行为: 新增只读 `GET /bizsim/projection?detail=studio`（`bizsim-studio/1` 投影）与 `/bizsim/cases` 可选 `recommendation` 字段；前端重构 `Decision Studio`（1120px 响应式 `@container` 双栏/单栏 Hero、4 色 `EvidenceCoverageBar`、SVG 龙卷风敏感性图、4 席专家光谱矩阵、情景矩阵、`B-*`/`SRC-*` `DshHoverCard(inline:true, grouped:true)`、与 `calc.mjs` 同构的本地只读 `WhatIfLab` + `inputActions.setDraft` 回对话草稿）并同步对齐 `Cases`（无框分隔行 + 裁决徽章 + Refresh-left/New-right）、`Settings`（2 列单选卡网格）与右栏 `Brief`（瘦身 + `EvidenceCoverageBar`）。
- 影响面: `_backlog/issues/2026-11-28-bizsim-decision-studio-and-native-ux.md`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/studio-store.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/client/client.js`, `docs/architecture/cockpit.md`, `checks/test/suite-census.json`, `tests/contracts/README.md`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/contracts/cockpit-shell.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L3
- 证据等级: controlled observation
- 实际跑了什么: `source tools/dev/env.sh && pnpm build:client`；`node --test tests/contracts/cockpit-studio.spec.mjs tests/contracts/cockpit-shell.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-settings-client.spec.mjs tests/contracts/client-modules.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs`（156/156 PASS）；真实 DSH Web GUI 无头 Chromium CDP 端到端实跑与双主题/双视口截图验收；`openspec:check` + `pnpm test` + `pnpm verify`。
- 证据坐标: `runtime/e2e/change2-shots/{studio-top-light-1280,studio-wide-light-1280,studio-bottom-light-1280,studio-dark-1280,studio-light-960,cases-unselected-light-1280,cases-selected-light-1280,cases-dark-1280,brief-slim-light-1280,settings-2col-light-1280,settings-2col-dark-1280}.png` 对照 `runtime/e2e/proto-compare/`；What-If slider 实时重算 `13.33 months | 27840 EUR | 420 EUR` -> `18 months`（`kpiAfter`）与 `Ask in chat` 填充 245 字符草稿且 `docOverflow960 === false`。
- 先红检查: 新增 `tests/contracts/cockpit-studio.spec.mjs` 等 4 项合约测试实现前 4 FAIL；反转 `what-if-calc.mjs` `calc.runway.v1` 公式系数后 `cockpit-studio.spec.mjs` FAIL（`13.333037 != 13.333333`），恢复后 3/3 PASS。
- 未执行的检查: none

## Deviation Register

- spec-trace-post-archive: `docs/reference/spec-trace.md` 的 2 条新增 REQUIREMENT proof rows 在 `pnpm openspec:archive` 合入主 spec 后立即补充并运行 `spec-trace.spec.mjs` 验证 | 遵循 `openspec/AGENTS.md`（未归档前主 spec 尚无新需求行） | `docs/reference/spec-trace.md`
