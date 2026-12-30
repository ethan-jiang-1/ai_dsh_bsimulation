# Proposal: exploratory-bp-specimens-and-whatif-lab

## Why

Change 1/3 (`bp-lock-engine-and-skills`) landed the constitution lock (`CHARTER.md` §18, `exploratory-bp-simulation.md`, `R-064`) and the unified causal `what-if` v2 engine (`bizsim-causal-what-if/2`). However, `model.causal` is still blocked by a triple fail-closed deadlock (`hasStudioModelData`, `isValidSpecimenStudio`, `STUDIO_LABS['what-if'].hasData`, plus `wire.ts` and `cockpit/studio.ts`), no clean exploratory BP flagship specimens exist yet, and `WhatIfLab` / `dossier-sections.tsx` still squeeze the lab beside `SensitivityTornado` leaving a 50% empty void.

## 可观察断言

- 入口: `GET /bizsim/specimens`、`GET /bizsim/projection?specimen=<id>&detail=studio` 与 `DecisionView` 统一 `WhatIfLab`
- 看到: 3 份干净探索型 BP 旗舰样例（`bp-chain-expansion`、`bp-ai-saas-launch`、`bp-hardtech-mfg`）通过全量 14 道门禁并透传 `model.causal`（legacy v1 快照零变化）；`WhatIfLab` 在全宽布局中零黑话展示三色结论底牌、`?` 导览条、生死滑块/红线、风险带 SVG 图与中文算式账本，390px 零溢出
- 反例: `model.causal` 触发 fail-closed 死锁或给 v1 吐出多余字段；`WhatIfLab` 被挤进 50% 列；界面出现 `DAG`/`Spearman`/`Triangular`/`#hex` 或新建第二个 `.module.css`

## What Changes

- 打通 `model.causal` 端到端投影与 fail-closed 校验（`what-if-causal.ts`、`what-if-causal-node.ts`、`shared/contracts.ts`、`cockpit/studio.ts`、`shared/methods/registry.ts`、`client/contract/{types,wire,specimen-store}.ts`），修复 `nodes` 未水合与 `goal_seeks` 键冲突 2 处真实代码缺陷，且保持 legacy v1 wire 快照零变化。
- 新增 3 份对标 `cafe-payback` 干净骨架（~34 文件、`0755` 目录、2 行只读 `bin/bsim` stub、零仓内路径反引号）的探索型 BP 旗舰样例：`bp-chain-expansion`、`bp-ai-saas-launch`、`bp-hardtech-mfg`，均过全量 14 道 `SPECIMEN_GATES` 与 `crossCheckBrief`。
- 新增 `client/decision/what-if-causal-lab.tsx` 并升级 `WhatIfLab` 内芯与 `studio.css`（复用现有样式文件，零新建 `.module.css`，保住 `M44`/`M57` 锚点与 `<style data-plugin>` `=== 2`）；修复 `dossier-sections.tsx` 全宽布局与开放 `STUDIO_LAB_HOST_FACTORY` 派发；修复 `SvgCartesianFrame` 390px 自适应高度与 `overflow: hidden`。
- 将 `cockpit/projection` 与 `cockpit/decision-ui` spec 从硬编码 5 引擎升级为动态 N:N 对齐，为 Change 3/3 彻底清退旧引擎扫清门禁。
- 明确不做：不改动 `cockpit/live-ui`（`tool-views.tsx`）、不删除 4 个旧引擎或 5 份旧样例、不改写 `GuidePage`/`SettingsTab`/`registration.tsx`（归 Change 3/3）；不触碰 `vendor/dsh/`、`preset.patch.yml`、`basis/SKILL.md`、`src/shared/what-if.ts`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: 动态 N:N 引擎与样例清单契约；透传并 fail-closed 校验 `model.causal`（legacy v1 wire 零变化）。
- `cockpit/decision-ui`: 升级 `WhatIfLab` 内芯承接 `bizsim-causal-what-if/2` 零黑话四块界面、全宽无空白洞布局、开放 factory slot 派发、390px SVG 自适应，并动态化 `STUDIO_LABS` N:N 对齐。

## Impact

- Owner files: `packages/bizsim-pack/src/shared/methods/{what-if-causal,registry}.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/methods/what-if-causal-node.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/{types,wire,specimen-store,studio.css,dictionaries-zh-methods.ts,dictionaries-en-methods.ts}`, `packages/bizsim-pack/src/client/decision/{what-if-causal-lab.tsx,studio-labs.tsx,dossier-sections.tsx,chart-kit.tsx}`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/specimens/{bp-chain-expansion,bp-ai-saas-launch,bp-hardtech-mfg}/`
- Compatibility: `projection-wire-snapshot.json` 字节级零变化；v1 `what-if` 案件与旧 5 份样例在 Change 2 期间保持原样只读兼容。
- Acceptance: `specimen`、`projection-v9`、`projection-wire-contract`、`cockpit-studio`、`cockpit-wire-narrowing`、`cockpit-charts-whatif`、`cockpit-surface`、`dsh-plugin-lifecycle`、`doc-structure`、`what-if-causal`、`test:client:whole`、`openspec:check` 与 `verify:closeout` 全绿。

## Decomposition

- source_issue: `2026-12-30-02-exploratory-bp-specimens-and-whatif-lab`
- change_count: 1
- this_change: exploratory-bp-specimens-and-whatif-lab
- carried_issues: none
- why_this_many: 恰好覆盖 `cockpit/projection` + `cockpit/decision-ui`（2/2 capability），一次打通 3 份旗舰样例、`model.causal` 投影链路与 `WhatIfLab` v2 内芯。
- not_split_because: 投影契约、样例数据与前端 `WhatIfLab` v2 互相依赖且共验证。
- landing_order: 2/3

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/studio.ts` & `packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx`
- seam: ui
- bounded question: 如何在不重写 V10 外壳、不破坏 v1 wire 快照、不新增 `.module.css` 的前提下，让 3 份探索型 BP 因果样例端到端跑通 `model.causal` 并呈现零黑话互动沙盘？
- adjacent contracts: `artifacts/scenarios` (`bizsim-causal-what-if/2`), `cockpit/workspace-ui` (Change 3/3)
- evidence seam: `specimen.spec.ts`, `projection-v9.spec.ts`, `cockpit-wire-narrowing.spec.ts`, `cockpit-studio.spec.ts`, `test:client:whole`
- not in scope: `tool-views.tsx`, `GuidePage`, `SettingsTab`, `registration.tsx`, 4 legacy engines deletion
- triggered policies: `openspec/policies/exploratory-bp-simulation.md`, `CHARTER.md` §18

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/projection/spec.md` + `openspec/specs/cockpit/decision-ui/spec.md`
- discovery entry: `GET /bizsim/specimens`, `DecisionView` (`WhatIfLab`)
- earliest capture layer: `cockpit/studio.ts` + `client/contract/wire.ts` + `client/decision/what-if-causal-lab.tsx`
