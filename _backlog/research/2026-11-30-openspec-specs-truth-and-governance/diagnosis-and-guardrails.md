---
topic: openspec-specs-truth-and-governance
intent: 沉淀对 DSH 插件双面架构、OpenSpec 2.1.1 源码机制与当前 327 条主 Spec 的定量体检，为今后防线（Issue 1-2）和存量重基线（Issue 3-4）提供单一事实依据。
---

# 诊断与防线设计：DSH 插件双面架构 × OpenSpec 2.1.1 原生机理

> 采样基线：2026-11-30，`@fission-ai/openspec@2.1.1`，`dsh-bizsim-pack@0.5.6`，`RUN_SCHEMA_VERSION = 11`（`SUPPORTED_SCHEMA_MIN = 7`），活卡 0，active change 0。

---

## 一、DSH 插件的根本：真正上线的智能体由哪两面构成？

按 `vendor/dsh/docs/architecture.md`、`docs/distribution/contract.md` 与 `docs/distribution/pack-conformance.md`，DSH（Cordis）是宿主骨架，BizSim 的唯一发布单元是 `packages/bizsim-pack/`（由 `package.json#files` 定义真实打包面）。上线运行的智能体由**两个强耦合行为面**组成：

| 行为面 | 真实打包资产（`packages/bizsim-pack/`） | 文件数 | 体积 | 运行职责 |
|---|---|---:|---:|---|
| **模型可见面（提示词/技能智能体面）** | `presets/*/preset.patch.yml`（5 角色 persona + 工具面隔离）<br>`presets/*/skills/*/SKILL.md`（11 个阶段/角色技能）<br>`scaffold/`（`AGENTS.md`、`reference/*`、案件模板） | 63 | ~97 KB | 经 `dsh-persona`、`dsh-skill-filesystem`、`dsh-agent-instructions` 组装成系统提示词与技能目录，决定智能体如何推进阶段、执行 H0/H1/H2、编排固定子代理与交付。DSH 铁律：**Model-visible ⟺ logged**。 |
| **确定性软件面（宿主/门禁/状态/UI）** | `cordis.patch.yml`（Bundle 层）<br>`src/index.js` + `src/host/` + `src/hitl/`（Cordis 钩子）<br>`src/cockpit/` + `src/client/`（投影路由 + Web 驾驶舱）<br>`src/lib/` + `scripts/bsim/`（`state.json` 单写者 + 16 门禁 + CLI）<br>manifest/icon/locale | 139 | ~1.41 MB | 经 Cordis `apply(ctx)`、`tools/pre-execute`、`user-questions/request`、`webServer` 与 `bsim` CLI 执行，决定工具权限拦截、磁盘状态机、结构语法门禁（G1–G21）与只读 UI 投影。 |

**第一性推论**：真正上线的 BizSim 智能体 = `模型可见面 × 工具与钩子面 × 状态与门禁面`。如果 `openspec/specs/` 与仓库门禁只守 `src/` 而放行 `presets/`、`skills/`、`scaffold/`，规格系统必然与真实运行的智能体脱节。

---

## 二、当前 `openspec/specs/` 定量体检（三大病灶实证）

### 1. 宏观规模与 10:1 “只增不减”棘轮

截至 2026-11-30，`openspec/changes/archive/` 共 **381** 个归档变更（其中带 delta **301** 个、`skip_specs: true` **87** 个），累计产生：
- **ADDED = 348 ｜ MODIFIED = 203 ｜ REMOVED = 34 ｜ RENAMED = 7**（增删比 **10.2 : 1**）。

当前 `openspec/specs/` 共 **13** 个 Capability，**7,451 行**、**327 条 Requirements**、**1,006 个 Scenarios**：

| Capability | 行数 | Reqs | Scenarios | 历史 Delta（次 / A / M / R / RN） | 主要病灶 |
|---|---:|---:|---:|---|---|
| `run-protocol` | 1,866 | 82 | 256 | 90 / 97 / 36 / 18 / 1 | 超级垃圾桶（含状态机/人工决策/rerun×3/calc/export/trace/提示词纪律/TS内部类型规范）；被迫维护补丁索引 `docs/reference/run-protocol-map.md`；`T-017` 长期未执行 |
| `cockpit` | 1,554 | 77 | 217 | 92 / 80 / 57 / 3 / 1 | 尾部 #32–#77 堆积 40+ 条单场景 bugfix 流水账，直接暴露 `DeliverableTurnCard`、`useEffect`、`SURFACE_CSS`、`bsim-button`、`aria-expanded`、`Object.keys(...)` 等内部实现 |
| `deployment` | 1,137 | 38 | 147 | 50 / 46 / 32 / 7 / 4 | 高度碎片化（`bsim setup` 8 条、`doctor` 4 条、路径保护 8 条）；混入 `0.3.x`/`0.4.0` 过渡叙事；含 2 条本属 `host-boundary` 的凭据继承钩子 |
| `run-gates` | 903 | 37 | 129 | 46 / 38 / 23 / 1 / 0 | **混入 5 条仓库内部工程门禁**（#20/#21/#22/#28/#29：`checks/gates/document-only.mjs` AST linter、`static-shapes.mjs` `strictNullChecks`，甚至直接点名 `Bug-227..247`） |
| `distribution` | 482 | 21 | 61 | 22 / 23 / 12 / 2 / 0 | 混入 1 条 `decision-brief`（#18）与 2 条 `agent-orchestration`（#19/#21）；manifest/manual/market-index 轻度碎片 |
| `decision-brief` | 425 | 20 | 56 | 18 / 18 / 13 / 0 / 0 | 尾部 #15–#20 为微修追加；保留 `v5+`/`v8`/`v9` 时代层叠 |
| `host-boundary` | 327 | 15 | 40 | 17 / 15 / 6 / 2 / 1 | 较干净，但 Cordis 契约/日志/receipt 可进一步折叠归并 |
| `simulation-basis` | 302 | 14 | 43 | 13 / 12 / 9 / 0 / 0 | 较干净，保留 `v0–v2`/`v2+`/`v3+` 死版本条件；#10–#14 可与前文归并 |
| `legacy-runs` | 165 | 12 | 21 | 7 / 13 / 2 / 1 / 0 | 含 `run_schema_version: 1` 及多条重复单行条款（#2 vs #10，#3 vs #9） |
| `expert-panel` | 109 | 3 | 14 | 7 / 0 / 9 / 0 / 0 | 干净；另有一条面板规则误落 `run-gates` #32 |
| `scenario-model` | 101 | 5 | 12 | 6 / 3 / 4 / 0 / 0 | 保留 `v0–v5` 死版本条件；另有 2 条 `calc` 规则误落 `run-protocol` #26/#70 |
| `assessment` | 47 | 2 | 6 | 1 / 2 / 0 / 0 / 0 | 干净；含 `v5+` 前缀可去噪 |
| `candidate-plan` | 33 | 1 | 4 | 1 / 1 / 0 / 0 / 0 | 干净；含 `v7+` 前缀可去噪 |
| **合计** | **7,451** | **327** | **1,006** | **301 / 348 / 203 / 34 / 7** | **前 4 个域占总行数 73%、总需求数 72%** |

### 2. 结构性倒挂：为什么同时出现“过度写 Spec”与“提示词绕过 Spec”？

源码定位锁定 4 个互相咬合的机制断点：

1. **`bug-fix.md` 与 `checks/gates/openspec.mjs` 正面打架**
   - `openspec/methods/bug-fix.md`（Step 5）要求“修 bug 不得改变契约（do not change the contract）”。
   - 但 `checks/gates/openspec.mjs`（`skipSpecsRuntimeErrors`）一刀切禁止触碰 `packages/bizsim-pack/src/` 的变更使用 `skip_specs: true`。
   - 叠加 OpenSpec 2.1.1 `Validator` 对 `MODIFIED` 强制防丢 scenario（`#1477`）以及 `templates/spec.md` 只给 `## ADDED Requirements` 模板，修 `src/` bug 的 Coding Agent 被迫在主 Spec 末尾追加一条新 `ADDED Requirement`，直接制造出大量微 bugfix 与内部实现污染。
2. **受控面只守 `src/`，放行全部提示词/技能/Scaffold 改动**
   - `skipSpecsRuntimeErrors` 与 `isCoreImpactFile` 仅检查 `packages/bizsim-pack/src/`，不检查 `presets/`、`skills/`、`scaffold/`、`scripts/bsim/`、`cordis.patch.yml`。
   - 实证：`openspec/changes/archive/STATUS.md` 中 `2026-11-28-subagent-collaboration-skill-alignment` 与 `2026-11-19-preset-skill-contract` 均改动了上线智能体的技能与手册，却以 `skip_specs: true`（`src/` untouched）落地，主 Spec 零更新。
   - `openspec/methods/issues-to-openspec.md` Step 2 能力表也没有给模型可见面设立能力归属。
3. **`openspec/config.yaml` 缺失 `rules.specs`，且 `context` 错配**
   - 按 `@fission-ai/openspec@2.1.1` 源码（`instruction-loader.js`、`project-config.d.ts`）：`openspec instructions <artifact>` 仅精确读取 `config.rules[artifactId]`，且 `openspec-sync-specs` 合并主 Spec 前专门拉取 `rules.specs`。
   - 本仓 `openspec/config.yaml` 写了 `rules.proposal`、`rules.design`、`rules.tasks`，唯独**空白 `rules.specs`**；`context` 塞了 6.3KB 流程细则却未写清 DSH 插件双面架构与主 Spec 红线；`operations.{apply,archive}.guidance` 未覆盖模型可见面校验与废弃清理。
4. **现实漂移与历史死版本已存在**
   - `packages/bizsim-pack/src/lib/state.mjs` 已是 `RUN_SCHEMA_VERSION = 11`、`compat.mjs` 支持 `v7..v11`，但 `openspec/changes/archive/STATUS.md` 仍写 `v10` / `v7..v10`，且底部 `Current-spec debt` 尚未结清；
   - 主 Spec 仍残留 `v0–v2`、`v0–v5`、`v1`、`0.3.x` 等早于支持下限的死条款；
   - `docs/reference/spec-trace.md` 虽 1:1 覆齐 327 条，但存在多条需求复用同一测试标题的敷衍映射，且 4 条核心 Lead 运行行为长期挂 `human:` 备注。

---

## 三、对齐 OpenSpec 2.1.1 原生机理的防线设计

依据 `@fission-ai/openspec@2.1.1` 真实源码与 OpenSpec 内部消化文档（`OpenSpec/_digested`），必须严守 5 条原生边界：

1. **`.openspec.yaml` 白名单与 `x-*` 扩展键**：仅 7 个原生键（`schema`, `created`, `goal`, `affected_areas`, `initiative`, `skip_specs`, `retire_capabilities`）；项目自定义标记**必须加 `x-` 前缀**（如 `x-conforms-to`），否则 CLI 每次调用都会报未知键告警。
2. **`config.yaml` 只是 Prompt Guidance，不是硬门禁**：
   - `context` 只放短小恒定原则（不复制 catalog / taxonomy / 长流程手册）；
   - 补全 `rules.specs` 精准约束 delta 编写与主 Spec 合并；
   - `operations.apply.guidance` 与 `operations.archive.guidance` 分别承接实施期（双轨验证）与归档期（废弃清理/trigger 扫描）提醒；
   - 真正要阻断的规则必须落在 `openspec validate --all --strict` + `checks/gates/openspec.mjs` + `tests/contracts/*`。
3. **两步窄发现 + 薄外部 Catalog**：升级 `openspec/methods/issues-to-openspec.md` 能力表为薄 Catalog（`path | Domain | Purpose | keywords | 边界(不负责什么)`），继续由 `checks/gates/process.mjs` 1:1 校验；Agent 必先 `list --specs` / 读 Catalog → `openspec show <id> --type spec --json --no-scenarios` → 仅拉目标 block 原文。
4. **纯实现 / 契约内 Bugfix 回归 `skip_specs: true` + `x-conforms-to`**：
   - 受控打包面扩展为 `packages/bizsim-pack/package.json#files` 全部上线产物（含 `presets/`、`skills/`、`scaffold/`、`scripts/bsim/`、`cordis.patch.yml`、`src/`）；
   - 触碰上线产物的变更仅允许两种合法路径：① 行为/契约变化 → 必写 delta spec；② 契约内 bugfix / 纯重构 → `skip_specs: true` + `x-conforms-to: <capability>::<existing-requirement>`（门禁校验目标需求存在 + 必有 red→green 回归测试）。
5. **结构变化走“受控重基线”，日常演化走“delta + archive + 定期巡检”**：
   - 日常新增/修改/删旧走标准 delta + `archive`（整域退役用原生 `retire_capabilities: true`）；
   - 存量拆域、大折叠与清毒走**一次性受控重基线（Controlled Rebaseline）**（当前 0 active changes 正是最佳窗口），并同步升级 `spec-trace.md`、Catalog、`STATUS.md`、合约测试与 `decisions.md`；
   - 在 `openspec/triggers.md` 固化周期巡检与废弃清理触发器（minor 发版 / 单域满 15 次 delta / 上调 `SUPPORTED_SCHEMA_MIN`）。

---

## 四、建议的 4 张下游 Issue 落地顺序

1. **Issue 1（`openspec-control-plane-and-catalog`）**：先配对 `openspec/config.yaml`（瘦身 `context` + 补 `rules.specs` + 补 `operations`）、`schemas/bizsim/`（DSH 正反例 + 并行模板）、薄 Catalog（`issues-to-openspec.md`）、`triggers.md` 与 `new-change.mjs` 引导。
2. **Issue 2（`openspec-anti-drift-and-conformance-gates`）**：焊死 `checks/gates/openspec.mjs` 硬门禁（`package.json#files` 全打包面监管、`skip_specs: true` + `x-conforms-to`、反污染嗅探、单域容量棘轮门禁）并更新 `bug-fix.md` / `openspec/AGENTS.md` / 单测。
3. **Issue 3（`openspec-specs-controlled-rebaseline`，`protected`）**：按 `rebaseline-mapping.md` 执行存量受控重基线（清退 5 条仓库 lint + 2 条 TS 内部规范 + `v0..v6` 死版本、拆解 `run-protocol` 关闭 `T-017`、压实 `cockpit`/`deployment`/`run-gates` 等、同步 `spec-trace` & 结清 `STATUS.md`、清零 Issue 2 临时存量棘轮）。
4. **Issue 4（`agent-surface-spec-and-dual-track-sync`）**：走全新 OpenSpec 标准流程补齐 `agent-orchestration`（5 Preset / 11 Skill / Scaffold 契约），扩展 `carrier-consistency.spec.mjs` L1 静态互校，并将原 `human:` 核心智能体条目分级锚定到 L1/L2（`dsh-llm-replay`）/L3.5（`probe:eval`）。
