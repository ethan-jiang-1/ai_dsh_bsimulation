# Proposal: retire-legacy-engines-and-guide-extension

## Why

Change 1/3 locked the exploratory-BP north star and landed the unified causal `what-if` v2 engine (`bizsim-causal-what-if/2`). Change 2/3 shipped three gate-verified exploratory BP flagship specimens (`bp-chain-expansion`, `bp-ai-saas-launch`, `bp-hardtech-mfg`), wired `model.causal` end-to-end, and upgraded `WhatIfLab` to full-width zero-jargon `WhatIfCausalLab`. However, the repository still carries the four abandoned vertical SMB engines (`multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`), their UI labs, 5 legacy specimens (including `cafe-payback`), the 5-engine selector forced into `SettingsTab`/`SettingsEntry`/root `settings.section`, and cafe-hardcoded `GuidePage` copy.

## 可观察断言

- 入口: `bsim methods --list`、`GET /bizsim/methods`、`GET /bizsim/specimens`、`SettingsTab`/`SettingsEntry`、`GuidePage`
- 看到: 全仓注册表（`SharedMethodRegistry`/`NodeMethodRegistry`/`STUDIO_LABS`）1:1:1 纯净收敛为 `what-if` 单核心 + 3 份探索型 BP 旗舰样例（零 4 个旧引擎源码/样例/模板残留）；设置页清爽回归节奏/证据/交付/语言；体验台含纯 `--dsw-*` 透明因果原理 SVG 图解 + 3 份活体示范零串台 + 3 招用法指南卡；浅/深色 390px/1280px `probe:ui-sweep` 全绿；突变基线保持 99/99 击杀（零放松）
- 反例: 仓内仍残留 `multi-period-cashflow`/`funnel-cohort`/`inventory-working-capital`/`pricing-channel-mix`/`cafe-payback` 注册或样例噪声；`SettingsTab` 仍显示 5 引擎单选；`GuidePage` 仍出现咖啡店串台或黑话；无凭证却宣称真模型行为已验证

## What Changes

- 原子删除 4 个废弃旧引擎（8 个 `.ts`）、4 份 `ENGINE.md`、4 个 UI Lab（`cashflow-lab.tsx`、`funnel-cohort-lab.tsx`、`inventory-wc-lab.tsx`、`pricing-mix-lab.tsx`）、5 份旧样例（含 `cafe-payback`）与 4 个专属测试文件；更新 `SharedMethodRegistry`/`NodeMethodRegistry`/`STUDIO_LABS`（1:1:1 仅剩 `what-if`）、`artifact-schemas.ts`（30 → 26）、`what-if/ENGINE.md` 与 `DEFAULT_SPECIMEN_ID`（指向 `bp-chain-expansion`）、`sim-engines`/`simulate`/`start` skill、scaffold 引用文档、`doc-maps`、`spec-trace` 及 probes（`oracle.ts`、`dom-replay.ts`、`ui-sweep.ts`、`defect-families.json`）。
- 替换 `checks/mutants/run.ts` 中针对已删除旧引擎的 `M91..M93` 为 3 条覆盖 `what-if-causal-node.ts`、`wire.ts`、`what-if-causal.ts` 的新突变，保持总数 99 且 99/99 击杀（零基线放松）。
- 瘦身设置页：移除 `EngineMethodSelector`、`EngineCatalogSettingsSection`、root `settings.section`（`bizsim-engines`，宿主槽位 31 → 30）与 `SettingsEntry` 下拉菜单中的引擎切换区（11 → 5 项），并清理废弃中英字典键与 CSS。
- 在不推倒重来 V10 骨架的前提下延伸 `GuidePage`：顶部新增纯 `--dsw-*` SVG 透明因果推演图解；原 `bsim-guide-engines` 位置原地切为「同一套引擎 · 3 份跨行业探索型 BP 活体示范」3 个 Tab（动态标题/问题/披露/横幅，彻底清除咖啡店串台与“下一里程碑升级”过时文案）；复用 `.bsim-guide-method-grid` 增加「3 招把引擎用出最大威力」指南卡。
- 明确不做：不修改 `vendor/dsh/`、`preset.patch.yml`、`basis/SKILL.md`、`src/shared/what-if.ts` 或 `cockpit/live-ui`（`tool-views.tsx`）；不重写 `Cases`/`Quickstart`/`Process`/`Ambient`；不删除 `checks/quality/coverage-baseline.json` 条目。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `artifacts/scenarios`: 退役 4 个垂类旧引擎对应的 3 条独立 Requirement，并将同构注册表收敛为单一 `what-if` v2 核心引擎。
- `cockpit/workspace-ui`: 移除 root `settings.section` 与 5 引擎选择器，并将 `GuidePage` 延伸为「透明因果 SVG 图解 + 3 份探索型 BP 活体示范 + 3 招用法卡」。

## Impact

- Owner files: `packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/methods/`, `packages/bizsim-pack/src/methods-specs/`, `packages/bizsim-pack/specimens/`, `packages/bizsim-pack/src/shared/{artifact-schemas,contracts}.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/client/{registration.tsx,settings/settings.tsx,intake/guide.tsx,decision/studio-labs.tsx,decision/decision-studio.tsx,contract/*}`, `packages/bizsim-pack/presets/lead/skills/{sim-engines,simulate,start}/SKILL.md`, `packages/bizsim-pack/scaffold/`, `probes/`, `checks/mutants/run.ts`, `docs/reference/spec-trace.md`, `tests/`
- Compatibility: Legacy v1 `what-if` cases and `projection-wire-snapshot.json` remain readable and untouched; old `_run-settings.json` files carrying retired `simulation_method` values degrade cleanly to `'auto'` on read.
- Acceptance: `pnpm test`, `pnpm test:client:whole`, `pnpm openspec:check`, `pnpm verify:closeout`, `pnpm test:mutants --record-baseline` (99/99 killed), `pnpm probe:ui-sweep` (`--live` and `--matrix`), and `pnpm probe:trajectory` (or honest `BLOCKED` if uncredentialed).

## Decomposition

- source_issue: `2026-12-30-03-retire-legacy-engines-and-guide-extension`
- change_count: 1
- this_change: retire-legacy-engines-and-guide-extension
- carried_issues: none
- why_this_many: 恰好覆盖 `artifacts/scenarios` + `cockpit/workspace-ui`（2/2 capability），在单一原子变更里同步清除后端 4 个旧引擎与前端设置/体验台门面，避免中间态断层。
- not_split_because: `SharedMethodRegistry`/`NodeMethodRegistry`/`STUDIO_LABS`/`ENGINE.md`/`specimens/`/`GuidePage` 强联动 parity，必须一次原子收口。
- landing_order: 3/3

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/intake/guide.tsx` & `packages/bizsim-pack/src/client/settings/settings.tsx`
- seam: ui
- bounded question: 如何在保持 V10 骨架、零放松突变基线（99/99）与 v1 只读兼容的前提下，原子清退 4 个放弃的垂类引擎与 5 份旧样例，并把 `GuidePage` 延伸为通俗易懂的透明因果体验台？
- adjacent contracts: `cockpit/projection`, `cockpit/decision-ui` (Change 2/3)
- evidence seam: `cockpit-client.spec.ts`, `cockpit-settings-client.spec.ts`, `cockpit-client-interactions.spec.ts`, `dsh-plugin-lifecycle.spec.ts`, `specimen.spec.ts`, `simulation-methods.spec.ts`, `probe:ui-sweep`, `checks/mutants/run.ts`
- not in scope: `vendor/dsh/`, `preset.patch.yml`, `basis/SKILL.md`, `src/shared/what-if.ts`, `tool-views.tsx`, `coverage-baseline.json`
- triggered policies: `openspec/policies/exploratory-bp-simulation.md`, `CHARTER.md` §18

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/artifacts/scenarios/spec.md` + `openspec/specs/cockpit/workspace-ui/spec.md`
- discovery entry: `GuidePage`, `SettingsTab`/`SettingsEntry`, `bsim methods --list`
- earliest capture layer: `shared/methods/registry.ts` + `client/registration.tsx` + `client/intake/guide.tsx`
