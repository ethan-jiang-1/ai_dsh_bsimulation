---
status: 已结
opened: 2026-12-30
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent:7ce49040-6e5b-4892-9ba5-faeaf65191d5
review_note: AC1: tests/lib/method/simulation-methods.spec.ts + tests/lib/cockpit/specimen.spec.ts + checks/mutants/run.ts (retired 4 vertical engines, 4 UI labs, 5 legacy specimens incl. cafe-payback, 4 tests; sole 1:1:1 what-if v2 registry + 3 exploratory BP specimens; artifact-schemas 30->26; M91..M93 replaced in-place keeping 99 mutants). AC2: tests/contracts/cockpit-settings-client.spec.ts + tests/contracts/dsh-plugin-lifecycle.spec.ts + tests/lib/run/run-settings.spec.ts (SettingsTab/SettingsEntry slimmed to pace/evidence/output, root settings.section removed, 30 host slots + 1 studio lab, dead branch and 7 orphaned CSS rules removed, retired method POST rejected 400 and normalized on read). AC3: packages/bizsim-pack/src/client/intake/guide.tsx + tests/contracts/cockpit-client.spec.ts + tests/contracts/dsh-whole-client-assembly.vitest.ts (pure --dsw-* SVG causal flow diagram, 3 exploratory BP live demos aligned with specimens README/RUN/CURRENT, zero cafe-payback copy, 3 usage tip cards). AC4: pnpm probe:ui-sweep (--live 12/12 + --matrix 7/7 zero defects), pnpm test (368/379 initial + all 11 fixed suites green + 5/5 post-review suites 126/126 PASS), pnpm test:client:whole (7/7 59/59 PASS), pnpm verify:fast (30/30 PASS); probe:trajectory BLOCKED (no shell LLM credentials; local credentials file not inspected).
---

# Issue: 03 — 彻底清退 4 个旧引擎噪声、设置页瘦身与体验台科普延伸（Change 3/3）

> **全局推进顺序（3 Issue ↔ 3 Change 严格 1:1，Option B 极致纯净 1:1:1 `what-if` 单核心）**：[01 宪章锁 + 统一引擎 + Agent Skill](./2026-12-30-01-bp-lock-engine-and-skills.md) → [02 旗舰样例、投影与 WhatIfLab 内芯升级](./2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) → **`[03 本卡 · 彻底除噪与体验台科普延伸]`**
> 来源研究：[2026-12-30-universal-bp-what-if-architecture](../research/2026-12-30-universal-bp-what-if-architecture/README.md)（[说服力 UX 呈现](../research/2026-12-30-universal-bp-what-if-architecture/persuasion-ux-and-migration-options.md) · [零黑话交互原型](../research/2026-12-30-universal-bp-what-if-architecture/ux/index.html)）

## 问题与期望结果

人类已明确拍板 **Option B**：只留增强版 `what-if` 单一核心引擎（子能力/蓝图挂在 `what-if` 底下），**彻底删除 `multi-period-cashflow`、`funnel-cohort`、`inventory-working-capital`、`pricing-channel-mix` 4 个放弃的旧引擎与冗余噪声**，同时在**不推倒重来 V10 UI** 的前提下，把体验台延伸成通俗易懂、有图有示范、能让使用者更有信心用好引擎的科普入口。

**期望结果（`cockpit/workspace-ui` + `artifacts/scenarios`）**：
1. **原子连根清理 4 个放弃引擎与全部冗余噪声（极致纯净 1:1:1 `what-if` 单核心）**：
   - 删除 4 个共享/Node 引擎源码（8 个 `.ts`）、4 份 `ENGINE.md`、4 个 UI Lab（`cashflow-lab.tsx`、`funnel-cohort-lab.tsx`、`inventory-wc-lab.tsx`、`pricing-mix-lab.tsx`）、旧 4 份 SMB/现金流样例与旧 `cafe-payback`（连同 156+ 冗余模板/脚手架文件彻底消失，打包 `specimens/` 仅留 3 份干净探索型 BP 旗舰样例）；
   - 清理对应专属单测、废弃中英字典键，并把旧 `M91..M93` 突变原地替换为 3 条因果/wire 活跃突变（与 Change 1 新增 `M94..M99` 一起维持基线 **99/99** 100% 击杀）；
   - 同步更新 `what-if/ENGINE.md`、`sim-engines/SKILL.md`、`DEFAULT_SPECIMEN_ID`、`SharedMethodRegistry`/`NodeMethodRegistry`/`STUDIO_LABS`（全部 1:1:1 只剩 `what-if`）并执行四连同步。
2. **设置页减法去噪**：
   - 从 `SettingsTab`、`SettingsEntry` 与 `registration.tsx` 移除 12-30 硬加的 5 引擎单选卡、`formulaCount` 徽章与 `EngineCatalogSettingsSection`（`settings.section`），恢复清爽的 V10 决策节奏/证据/交付/语言设置页；同步更新 `dsh-plugin-lifecycle.spec.ts`、`cockpit-client.spec.ts`、`cockpit-settings-client.spec.ts`、`cockpit-client-interactions.spec.ts` 槽位与断言。
3. **体验台通俗易懂的科普与示范延伸（`GuidePage`，仅扩张延伸、不推倒重来）**：
   - 顶部新增 1 张 **「透明因果推演图解（纯 `--dsw-*` SVG）」**：零术语一眼看清「计划书/区间依据 → 透明中文算式链（红队查漏）→ 4 把决策透视镜」；
   - 原 `bsim-guide-engines` 位置原地切为 **「同一套引擎 · 3 份跨行业探索型 BP 活体示范」**（连锁跨城扩张 / AI SaaS 0→1 / 硬科技智能产线）3 个 Tab，全部标题/披露/横幅动态取自当前样例（彻底清除咖啡店串台与“下一里程碑升级”过时文案）；
   - 复用现成 `.bsim-guide-method-grid` 样式延伸 **「3 招把引擎用出最大威力」** 轻量指南卡（给区间不猜单点 / 点开算式挑刺+试最坏情况 / 盯紧第 1 个最值得先摸清的事）。
4. **全链路视觉扫查与真模型轨迹收官**：
   - 在隔离开发态 GUI（`tools/dev/gui.sh`）执行浅/深色 `probe:ui-sweep`（390px + 1280px，覆盖 3 份体验台示范、`WhatIfLab`、清爽版 Settings 与回执卡）；
   - 若具备模型凭证，跑通 `probe:trajectory`（`T-034`：探索型 BP WWHTBT 问数、1–2 轮零读源码写对因果图、`critic` 从中文算式表抓漏项）；无凭证时诚实标 `BLOCKED`。

## 当前情况

- 依赖 [Issue 02](./2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) 归档后启动。
- 经查 `funnel-cohort`/`inventory-working-capital`/`pricing-channel-mix` 从未发版；人类已确认连曾随 `0.7.3` 发版的 `multi-period-cashflow` 一并删除（Option B）。

## 未决问题

真模型轨迹验证依赖环境是否具备有效模型凭证；无凭证时按 [AGENTS.md](../../AGENTS.md) 诚实记录 `BLOCKED`。

## 下一步

待 [Issue 02](./2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) 归档后，将本卡转为 `待落地` 并开立收官变更（`retire-legacy-engines-and-guide-extension`）。

## 方案与取舍

- **零残留彻底除噪（Option B）**：全部 4 个非 `what-if` 引擎与 5 份旧样例在一次原子变更内连根清除，不留“藏起来的死代码”；突变基线原地替换 `M91..M93`，维持 **99/99** 100% 击杀。
- **延伸而非推倒重来**：保留 V10 `GuidePage` 骨架与 `.bsim-guide-method-grid` 样式，新增纯 `--dsw-*` SVG 因果图解与 3 招用法卡，零外部依赖、零 `#hex`、100% 双语对齐。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/workspace-ui`, `openspec/specs/artifacts/scenarios`
- 入口: `GuidePage`、`SettingsTab`/`SettingsEntry`、`bsim methods --list`、`pnpm probe:ui-sweep`、`pnpm probe:trajectory`
- 看到: 全仓注册表与打包 `specimens/` 纯净收敛为 1 个 `what-if` 核心 + 3 份探索型 BP 旗舰样例（零 4 个旧引擎源码/样例/模板残留）；设置页清爽无 5 引擎单选；体验台含透明因果 SVG 图解 + 3 份活体示范零串台 + 3 招用法指南卡；浅/深色 390px/1280px `probe:ui-sweep` 全绿
- 反例: 仓内仍残留 `multi-period-cashflow`/`funnel-cohort`/`inventory-working-capital`/`pricing-channel-mix` 注册或样例噪声；`GuidePage` 仍出现咖啡店串台或黑话；`SettingsTab` 仍显示 5 引擎迫选；无凭证却宣称真模型行为已验证
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-settings-client.spec.ts`、`tests/contracts/cockpit-client-interactions.spec.ts`、`tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/lib/cockpit/specimen.spec.ts`、`pnpm test:mutants`、`pnpm probe:ui-sweep`、`pnpm probe:trajectory`（有凭证）、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/` 或 `cockpit/live-ui`（`tool-views.tsx`）；不重写 `Cases`/`Quickstart`/`Process`/`Ambient`

## Change map

- change_count: 1
- changes: retire-legacy-engines-and-guide-extension
- why_this_many: 恰好覆盖 `cockpit/workspace-ui` + `artifacts/scenarios`（2/2 capability），在单一原子变更里同步清除后端 4 个旧引擎与前端 5 引擎设置/体验台门面，避免任何中间态断层。
- not_split_because: `SharedMethodRegistry`/`NodeMethodRegistry`/`STUDIO_LABS`/`ENGINE.md`/`specimens/`/`GuidePage` 强联动 parity，必须一次原子收口。
- landing_order: 3/3（终棒收官）

## 验收标准

- AC1: 彻底删除 `multi-period-cashflow`、`funnel-cohort`、`inventory-working-capital`、`pricing-channel-mix` 源码/`ENGINE.md`/UI Labs/旧样例（含 `cafe-payback` 与 156+ 模板残留）/专属单测与字典/旧突变 `M91..M93`，全仓纯净收敛为 1:1:1 `what-if` v2 单核心 + 3 份探索型 BP 旗舰样例。
- AC2: `SettingsTab`/`SettingsEntry`/`registration.tsx` 移除 5 引擎单选卡、`formulaCount` 与 `EngineCatalogSettingsSection`，回归清爽设置页。
- AC3: `GuidePage` 在不推倒重来的前提下延伸「透明因果原理 SVG 图解 + 3 份探索型 BP 活体示范零串台 + 3 招用法指南卡」，纯 `--dsw-*`、零 `#hex`、零黑话、双语 100% 同步。
- AC4: 浅/深色 390px/1280px `probe:ui-sweep` 全绿；有凭证时完成 `probe:trajectory`（`T-034`），无凭证诚实标 `BLOCKED`；`pnpm test:mutants`（99/99 击杀）、`pnpm test`、`pnpm test:client:whole` 与 `pnpm verify:closeout` 全绿。

## 落地关联

- change: `retire-legacy-engines-and-guide-extension` (archived 2026-12-30)
