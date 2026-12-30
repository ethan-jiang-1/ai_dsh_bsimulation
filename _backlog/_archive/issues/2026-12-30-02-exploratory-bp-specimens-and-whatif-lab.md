---
status: 已结
opened: 2026-12-30
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent:30e1ea4f-d861-4373-8f14-5c768cf7d390
review_note: AC1: 3 exploratory BP v2 specimens (bp-chain-expansion, bp-ai-saas-launch, bp-hardtech-mfg) pass 14/14 gates + session_id:null; AC2: model.causal projected and wire-narrowed with projection-wire-snapshot.json byte-identical; AC3: WhatIfCausalLab full-width, open STUDIO_LAB_HOST_FACTORY, zero #hex/jargon/CJK-outside-zh, zero new .module.css; AC4: projection/decision-ui dynamic N:N specs + 11 targeted suites (140/140) + whole-client (59/59) + verify:fast 30/30 green (dual review 30e1ea4f + b7f93ee9).
---

# Issue: 02 — 3 份探索型 BP 旗舰样例、因果投影与 WhatIfLab 内芯升级（Change 2/3）

> **全局推进顺序（3 Issue ↔ 3 Change 严格 1:1，Option B 极致纯净 1:1:1 `what-if` 单核心）**：[01 宪章锁 + 统一引擎 + Agent Skill](2026-12-30-01-bp-lock-engine-and-skills.md) → **`[02 本卡 · 旗舰样例、投影与 WhatIfLab 内芯升级]`** → [03 彻底清退 4 个旧引擎 Noise 与体验台科普延伸](2026-12-30-03-retire-legacy-engines-and-guide-extension.md)
> 来源研究：[2026-12-30-universal-bp-what-if-architecture](../../research/2026-12-30-universal-bp-what-if-architecture/README.md)（[说服力 UX 呈现](../../research/2026-12-30-universal-bp-what-if-architecture/persuasion-ux-and-migration-options.md) · [零黑话交互原型](../../research/2026-12-30-universal-bp-what-if-architecture/ux/index.html)）

## 问题与期望结果

V10 的大框架（`FullLifecycleDossier`、`chart-kit.tsx`、`Ambient`、`Cases`、`Quickstart`、`Process`、`Brief`、`tool-views.tsx` 回执卡）已具备高度柔韧的插槽设计，无需推倒重来。在 [Issue 01](2026-12-30-01-bp-lock-engine-and-skills.md) 落地 `what-if` v2 引擎后，只需打通 **3 份旗舰探索型 BP 样例 + `model.causal` 5 处链路 + 仅升级 `WhatIfLab` 插槽内芯**，即可在不碰 `cockpit/live-ui` 与 V10 大框的前提下完成端到端闭环：

**期望结果（`cockpit/projection` + `cockpit/decision-ui`）**：
1. **3 份干净旗舰探索型 BP 样例（过全量 14 道 `SPECIMEN_GATES`）**：
   - 新消费连锁跨城扩张（3 店→10 店，24 月）、AI / B2B SaaS 0→1 新产品立项（前 6 月纯研发，24 月）、硬科技制造转型（自建产线 vs 外包试产，18 月）；
   - 严格对标 `cafe-payback` 干净骨架（~34 文件、`0755` 权限、2 行只读 `bin/bsim` stub、零多余模板/脚手架文件、零仓内路径反引号）。
2. **打通 `model.causal` 5 处投影与判空链路（零破坏 v1 快照）**：
   - 在 `shared/contracts.ts`、`cockpit/studio.ts`（条件展开 `...(causal ? { causal } : {})`，保护 `projection-wire-snapshot.json`）、`collectStudioConditionalRefs`、`hasStudioModelData`、`specimen-store.ts#isValidSpecimenStudio`、`hasWhatIfComputedOutputs` 与 `wire.ts` 补全 fail-closed 形状校验与暂估透传，彻底消除 Triple Fail-Closed 死锁。
3. **仅升级 `WhatIfLab` 插槽内芯（复用 `chart-kit.tsx`，零新建 `.module.css`）**：
   - 在 `studio-labs.tsx` 的 `WhatIfLab` 内芯承接 `bizsim-causal-what-if/2`（结论三色底牌 + 可展开中文算式账本/红队挑刺 + 生死滑块/影响排行/保底红线 + 不断流把握 % 与 P10/P50/P90 响应式 SVG 风险带 + 默认折叠 `? 怎么看懂这 4 块` 一句话导览条；严守零黑话、零 `#hex`、100% 双语对齐）；
   - 修复 `dossier-sections.tsx` 5 行布局：全宽 Lab 直接进 `.dossierBandGrid` 单列排布（消除 50% 右侧空白死洞与半宽挤压，避免与静态 `SensitivityTornado` 打架），同时解除封闭 `STUDIO_LABS` 前置拦阻；
   - 修复 390px 移动端适配（SVG 自适应 `viewBox` + `height: auto` + `overflow: hidden`、`.bsim-kpi-box` `min-width: 0`、算式表 `.bsim-table-wrap`）；新前端文件登记 `src/client/README.md`；不碰 `M57`/`M44` 突变锚点或更新对齐。
4. **将 `projection` / `decision-ui` spec 从硬编码 5 引擎升级为动态 N:N 对齐**（为 Change 3 彻底删除 4 个旧引擎扫清门禁）。

## 当前情况

- 依赖 [Issue 01](2026-12-30-01-bp-lock-engine-and-skills.md) 归档后启动。
- 实查 `tool-views.tsx` 回执卡已自带 `programVerified` 绿标、KPI 药丸与跳简报/场景按钮，无需改动 `cockpit/live-ui`。

## 未决问题

无阻塞问题。

## 下一步

待 [Issue 01](2026-12-30-01-bp-lock-engine-and-skills.md) 归档后，将本卡转为 `待落地` 并开立 `exploratory-bp-specimens-and-whatif-lab`。

## 方案与取舍

- **零重写 V10 外壳与 `tool-views.tsx`**：仅换 `WhatIfLab` 插槽内芯并修 5 行 `dossier-sections.tsx` 布局，样式复用 `decision-studio.module.css` / `studio.css`（保住 `<style data-plugin>` `=== 2` 生命周期断言）；
- **严守 `R-003`、`R-037`、`R-042`、`CHARTER §10`**：零外部图表库、只读内存重算、纯 `--dsw-*`、双语 100% 同步。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection`, `openspec/specs/cockpit/decision-ui`
- 入口: `GET /bizsim/specimens`、`GET /bizsim/projection?detail=studio`、`DecisionView` 统一 `WhatIfLab`
- 看到: 3 份干净探索型 BP 旗舰样例过 14 道门禁且 `/bizsim/specimens` 正常返回；`model.causal` 端到端透传且 v1 快照零破坏；`WhatIfLab` 全宽无空白洞、390px 零溢出、带 `?` 导览条、零黑话
- 反例: `model.causal` 触发 Triple Fail-Closed 死锁或给 v1 吐 `causal: null`；`WhatIfLab` 被挤进 50% 列或留下 50% 空白死洞；出现 `DAG`/`Spearman`/`Triangular` 或 `#hex`；新建第二个 `.module.css`
- 证据面: `tests/lib/cockpit/specimen.spec.ts`、`tests/lib/cockpit/projection-v9.spec.ts`、`tests/lib/cockpit/projection-wire-contract.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`pnpm test:client:whole`、`pnpm verify:closeout`
- 明确不做: 不改动 `cockpit/live-ui`（`tool-views.tsx`）、不删除旧引擎或改写 `GuidePage`/`SettingsTab`（归 [Issue 03](2026-12-30-03-retire-legacy-engines-and-guide-extension.md)）；不修改 `vendor/dsh/`

## Change map

- change_count: 1
- changes: exploratory-bp-specimens-and-whatif-lab
- why_this_many: 恰好覆盖 `cockpit/projection` + `cockpit/decision-ui`（2/2 capability），跑通这里即完成「新引擎 + Skill + 3 份旗舰样例 + V10 决策台因果互动沙盘」全链路闭环。
- not_split_because: `model.causal` 投影契约、3 份样例与 `WhatIfLab` v2 内芯互相依赖且共验证。
- landing_order: 2/3（待 [Issue 01](2026-12-30-01-bp-lock-engine-and-skills.md) 归档后执行）

## 验收标准

- AC1: 3 份干净旗舰探索型 BP 样例（~34 文件、`0755`、2 行只读 `bin/bsim` stub）通过 14 道 `SPECIMEN_GATES` 且在 `GET /bizsim/specimens` 正常列出。
- AC2: `model.causal` 打通 `shared/contracts.ts`、`cockpit/studio.ts`（v1 快照零变化）、`collectStudioConditionalRefs`、`hasStudioModelData`、`isValidSpecimenStudio`、`hasWhatIfComputedOutputs` 与 `wire.ts` 校验。
- AC3: `WhatIfLab` 内芯复用 `chart-kit.tsx` 完整呈现四步零黑话界面与 `?` 一句话导览条；`dossier-sections.tsx` 消除 50% 空白死洞并解除封闭 `STUDIO_LABS` 拦阻；390px 零水平溢出、零 `#hex`、零新建 `.module.css`。
- AC4: `projection` / `decision-ui` spec 升级为动态 N:N 对齐；`specimen`、`projection-v9`、`projection-wire-contract`、`cockpit-studio`、`pnpm test:client:whole` 与 `pnpm verify:closeout` 全绿。

## 落地关联

- change: `exploratory-bp-specimens-and-whatif-lab` (archived 2026-12-30)
