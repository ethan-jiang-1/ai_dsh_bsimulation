# Tasks

## 1. Update copy, metadata, docs, and tests

- [x] 1.1 更新 `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts` 与 `dictionaries-en-intake.ts`（`hero.headline`、`hero.subtitle`、`intake.v7.*`、`intake.placeholder.*`、`intake.cue.draftReady`）及 `packages/bizsim-pack/locale/{zh,en}.json`、`docs/glossary.md`。
- [x] 1.2 更新契约测试（`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-intake-concierge.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`），构建 `pnpm build:pack` 并验证全绿。

## 2. Sighting & Closeout

- [x] 2.1 Real entry: 重启隔离 dev GUI (`bash tools/dev/gui.sh --restart --json --verify`) 并运行 `pnpm test:page` 验证真实页面与 390×820 / 1280×800 几何。
- [x] 2.2 Falsifier: 回退 `hero.headline` 或 `intake.cue.draftReady` 会导致 `cockpit-client.spec.ts`、`cockpit-intake-concierge.spec.ts` 与 `dsh-whole-client-assembly.vitest.ts` 立即变红。
- [x] 2.3 完成 `--review-packet`、fresh-context 双轴复核、`pnpm verify:closeout` 与原子归档（change + issue + research）。

## Delivery Record

- 外部行为: 首屏 Hero 主标题定名为 `商业计划推演` / `Business Plan Simulation`（配 `BizSim` 徽标），侧栏保持 `商业推演 · BizSim` / `BizSim` 单行零截断；副标题、3 张起步卡与 placeholder 全面锚定商业计划书（BP）推演主线；草稿态明示「当前框内有未发送草稿（起步入口已暂隐）— 可直接发送，或清空返回首页」+ `清空草稿`。
- 影响面: `_backlog/_archive/issues/2026-12-31-entry-first-screen-polish.md`, `_backlog/_archive/research/2026-12-31-entry-first-screen-delight/2026-12-31-red-blue-adversarial-review.md`, `_backlog/_archive/research/2026-12-31-entry-first-screen-delight/entry-first-screen-delight.md`, `_backlog/_archive/research/2026-12-31-entry-first-screen-delight/README.md`, `_backlog/_archive/research/2026-12-31-entry-first-screen-delight/ux/dsh-shell.css`, `_backlog/_archive/research/2026-12-31-entry-first-screen-delight/ux/index.html`, `_backlog/_archive/research/README.md`, `_backlog/issues/2026-12-31-bp-hero-naming-and-home-copy.md`, `_backlog/research/2026-12-31-bp-hero-naming-and-home-ux/bp-hero-naming-and-home-ux.md`, `_backlog/research/2026-12-31-bp-hero-naming-and-home-ux/README.md`, `_backlog/research/2026-12-31-bp-hero-naming-and-home-ux/ux/index.html`, `_backlog/research/2026-12-31-bp-hero-naming-and-home-ux/ux/preview.css`, `_backlog/research/README.md`, `docs/architecture/cockpit-copy.md`, `docs/glossary.md`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/.openspec.yaml`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/design.md`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/proposal.md`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/review-binding.json`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/specs/cockpit/workspace-ui/spec.md`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/specs/platform/host-boundary/spec.md`, `openspec/changes/archive/2026-12-31-entry-first-screen-polish/tasks.md`, `openspec/changes/archive/INDEX.md`, `openspec/specs/cockpit/workspace-ui/spec.md`, `openspec/specs/platform/host-boundary/spec.md`, `packages/bizsim-pack/locale/en.json`, `packages/bizsim-pack/locale/zh.json`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/surface.css`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/intake/quickstart.tsx`, `packages/bizsim-pack/src/host/default-workspace.ts`, `probes/e2e/ui-sweep.ts`, `tests/contracts/cockpit-client.spec.ts`, `tests/contracts/cockpit-expert-onboarding.spec.ts`, `tests/contracts/cockpit-intake-concierge.spec.ts`, `tests/contracts/dsh-whole-client-assembly.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`, `tests/lib/host/host-default-workspace.spec.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: browser / contract
- 选层理由: 双语字典键集、Hero/侧栏真实装配与 390/1280 几何由 in-process client contract specs + whole-client + `dom-replay` (`test:page`) 确定性覆盖。
- 台阶: 2
- 实际跑了什么: 待 `--sync-record` 对账
- 证据坐标: `tests/contracts/cockpit-client.spec.ts`; `tests/contracts/cockpit-intake-concierge.spec.ts`; `tests/contracts/dsh-whole-client-assembly.vitest.ts`; `tests/contracts/dsh-whole-client-intake-expert.vitest.ts`; `tests/contracts/dsh-whole-client-decision.vitest.ts`; `probes/e2e/dom-replay.ts`
- 先红检查: 变更前 `cockpit-client.spec.ts` 锁定 `商业推演工作台`/`Business Simulation`；更新断言对齐新标题与 BP 副标题/草稿防误解文案后实施并通过全量回归
- 未执行的检查: `verify --strict-warnings`, `test:spec`, `test:e2e`, `test:checks`
- 删除项: 去除 Hero 主标题冗余的「工作台」三字（6 字更适配 390px 窄屏）；无新增死代码或样式。

## Deviation Register

- none: 按 `openspec/changes/bp-hero-naming-and-home-copy/design.md` 实施，无偏离。
