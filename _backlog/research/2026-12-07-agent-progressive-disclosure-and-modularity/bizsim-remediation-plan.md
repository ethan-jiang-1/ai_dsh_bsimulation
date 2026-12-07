---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 将泛化手册的 4 个本地槽位填入 BizSim 本仓宪章、vendor/dsh 原语基座与门禁约束，给出按活跃热点税排序的拆/留清单、各期 Skill 合流调用法、P0/P1/P2 排期与待拍板问题
---

# BizSim 落地方案：4 槽本地适配与 P0/P1/P2 改造路线

> **适用范围**：BizSim 本仓实例（Repo-Specific · 活文档），将 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 8 节的 4 个本地槽位落入本仓，消费 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md)（基线 `4beb17f6`）的实测数据。
> **方法与 Skill 依赖**：下述 Matt 工程 Skill、`vendor/dsh` 原生治理方法与宿主原语（含无外部安装兜底）均定义在 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 2–3 节；跨仓 Skill 升格方案见 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)。

---

## 1. 本仓 4 个本地槽位填表（Adapter Slots Instantiation）

### Slot 1 — 运行时载体、预算与宿主原语基座
- **载体**：`packages/bizsim-pack/presets/`（5 角色 patch + 11 个 skill）、`packages/bizsim-pack/scaffold/`、`packages/bizsim-pack/cordis.patch.yml`。
- **既有门禁与探针**：`tests/contracts/presets.spec.mjs`（6,200 / 16,500 / 2,200 B 上限）；`tests/contracts/doc-contract.spec.mjs`（`scaffold/AGENTS.md` ≤ 60L / 500 词）；`probes/analyze/surface-audit.mjs`（`pnpm probe:surface-audit`，已监控 5 大 >4KB 热点上限、KV-cache 风险与 DSH 溢写/剪枝配置）；`openspec/rejected/agent.md`（`R-015`/`R-018`）。
- **宿主原语基座**：`vendor/dsh/packages/bundle/base/cordis.patch.yml`（`dsh-base`）已默认挂载 `agent-instructions`、`tool-skill`、`spill-local`、`spill-policy`（`12500`）、`compaction-tool-result-pruner`（`8192/4096/1024`）、`compaction-image-offload`、`tool-fs`（`presets/lead/preset.patch.yml` 亦显式配置了 `agent-instructions` 与 `tool-skill`）；**禁止在本仓重造截断/溢写轮子**。

### Slot 2 — 开发文档、权威层与入口守卫
- **载体**：根入口 `AGENTS.md` / `CHARTER.md` / `CONTEXT-MAP.md` / `docs/README.md`；四象限权威层 `openspec/`（`specs/`、`rejected/`、`triggers.md`、`policies/`）；仓级 `.agents/skills/`。
- **既有门禁与宪章**：`CHARTER.md` §7–§8；`checks/gates/process.mjs`、`checks/gates/doc-maps.mjs`（强制目录 `README.md` 列出所有直属文件）、`checks/gates/docs-links.mjs`、`checks/gates/rejected.mjs`、`checks/terms.mjs`；`openspec/rejected/repo.md`（`R-047`/`R-048`/`R-058`）。
- **上游借鉴**：遵循 `vendor/dsh/docs/AGENTS.md`——只卡常驻入口（不砍 `docs/reference/spec-trace.md` 等完整查找矩阵），红灯走 **Relocate → Condense → Raise**，删废话保命题完整。

### Slot 3 — 纯重构通道、测试发现配置与基线棘轮
- **变更通道**：`pnpm openspec:new <change> --issue <card> --conforms-to <cap>::<req>`（`R-049` 禁按文件/层建变更工厂）。
- **联动配置与守卫**：
  - 原 `whole-client.vitest.config.ts`（第 25 行硬编码了单文件 `dsh-whole-client.vitest.ts`，拆为 `tests/contracts/dsh-whole-client-*.vitest.ts` 后已并入根 `vitest.config.ts`，同步更新 `tests/contracts/README.md` 与 `docs/engineering/testing.md`）；
  - `checks/test/lanes.mjs` + `checks/test/suite-census.json`（仅管 `node:test` 四车道，拆 `.spec.mjs` 须跑 `pnpm test:census` 并同步 `docs/reference/spec-trace.md` 与 `tests/contracts/README.md`）；
  - `R-051`（`checks/`=judge、`probes/`=show、`tools/`=operate）、`R-052`（公共 seam 证明与 `executed_tests > 0`）、`R-053`（禁松动 `checks/quality/complexity-budget.json`、`checks/quality/coverage-baseline.json`、`checks/mutants/baseline.json`、`checks/test/suite-census.json`）；
  - 客户端改模块边界同步更新 `packages/bizsim-pack/src/client/README.md` 与 `pnpm build:client`（400 行预算出自 `tests/contracts/client-modules.spec.mjs` 与 `src/client/README.md`，并非 `R-NNN` 禁区）。

### Slot 4 — 运行时行为评测与规则代谢
- **载体与原语**：`openspec/policies/agent-eval-and-harness.md` 与 `vendor/dsh/` 原生回放/快照原语。
- **门槛**：`CHARTER.md` §14 与 `R-054`（行为宣称须固定三元组并跑 `repeat >= 3`，禁用 `n=1` 或未校准同族 Judge 当阻断门禁；同步守住 KV-cache 前缀稳定与 `Stress-test & Strip` 规则代谢，提示词改动前后对比首轮 prompt token）。

---

## 2. BizSim 具体文件「真该治」vs「别乱拆」清单

### 2.1 真该治（按活跃热点税与阻断紧迫度排序）

1. **原 `dsh-whole-client.vitest.ts`（4,491L / 16x / 3,082 KiB 热点税，P0 #1）**
   - **合流动作**：先用 `dsh-find-simplifications` 清理重复断言与冗余装配 → 再用 **`/improve-codebase-architecture`（显式点名此文件）+ `/codebase-design`** 抽出共享 DSH `TestClient`/`RemoteMock` 深模块（`tests/helpers/whole-client-harness.ts`，登记进 `tests/helpers/README.md`）→ 退役原 `whole-client.vitest.config.ts` 并转由根 `vitest.config.ts` 按正交 UI 契约域拆为 `tests/contracts/dsh-whole-client-*.vitest.ts`，同步更新 `tests/contracts/README.md` 与 `docs/engineering/testing.md`。
2. **`probes/e2e/dom-replay.mjs`（1,947L / 4x / 376 KiB 热点税，活跃增长，P0 #2）**
   - **合流动作**：`dsh-find-simplifications` + **`/improve-codebase-architecture` + `/codebase-design`**：剥离 Chrome/CDP 生命周期底座与纯函数几何评估器（`evaluateComposerGeometry` 等），按回放场景解耦，并同步更新 `probes/e2e/README.md`。
3. **`packages/bizsim-pack/src/client/` 400 行悬崖与 CSS 压行（3 份 `.mjs` 当前已 RED + 17 份贴线 + `shell.mjs` 1,160ch，P0 #3）**
   - **合流动作**：`dsh-find-simplifications` + **`/improve-codebase-architecture` + `/codebase-design`**：
     - 将 `shell.mjs` 内联在 JS 字符串里的 CSS 提取为多行格式化的独立样式模块/资源（注意 `vendor/dsh/.oxlintrc.json` 的 `@stylistic/max-len` 带 `ignoreStrings: true`，无法捕获 JS 字符串内 CSS，必须靠样式独立格式化治本）；
     - 修订 `tests/contracts/client-modules.spec.mjs` 与 `packages/bizsim-pack/src/client/README.md` 的 400 行一刀切红线，改为“逻辑代码行宽 + 样式格式分离 + `README.md` 模块图 + 职责内聚”组合守卫，顺带解开 `helpers.mjs`/`store.mjs`/`doc-actions.mjs` 爆红与字典浅拆。
4. **运行时贴顶载体与二跳操作文档（五大热点 94%–98% 满 + `bug-fix.md` / `dev-environment.md` / `.agents/skills/openspec-explore/SKILL.md`，P1）**
   - **合流动作**：先跑 **`/retro`** 取证真实摩擦，再组合 **`/writing-for-agents`** + DSH `dsh-doc-writing` / `dsh-prose-standard` / `dsh-trim-cot-leakage` / `agent-experience` / `dsh-doc` 41 行路由样板：
     - **Consumer B**：展开 `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`（18L / 2,680 B）过密单行补清完成判据；按 `zh`/`en` 分支披露 `COMMUNICATION.md`（同步更新 `tests/contracts/presets.spec.mjs` 与 `doc-contract.spec.mjs` 的引用断言）；删 `OPERATIONS.md` 中可从 `bsim --help` 现查的重复命令；按 `agent-eval-and-harness.md` 对 `presets/lead/preset.patch.yml` 做 `Stress-test & Strip` 代谢。
     - **Consumer B 宿主边界校正**：① **不对 Lead 启用 `ctx.tools.restrict()` 按阶段切工具**（Lead 仅 ~14 工具，中途改目录会破坏 KV-cache）；② `dsh-agent-instructions` 仅在第一方 `read`/`write`/`edit` 触达且文件名命中 `instructionFileCandidates`（`AGENTS.md`/`CLAUDE.md`/`CURRENT.md`）时按触达注入，shell 命令与 `reference/*.md` 不触发，仅当确实需要按子目录（如 `candidates/`）触达注入指令时才考虑。
     - **Consumer A**：按 **Relocate → Condense** 给 `AGENTS.md`（7,054/7,200 B）与 `CHARTER.md`（134/135L）腾出 ≥5% 余量；对 `openspec/methods/bug-fix.md`（479L）、`docs/engineering/dev-environment.md`（351L）和 `.agents/skills/openspec-explore/SKILL.md`（356L）做主干+分支指针下沉。
5. **低频/冻结结构债与 Consumer A 观测缺口（P2，遵循 YAGNI）**
   - **治理波次突发/低频巨石**（下次改动到该域时优先顺手拆，避免无谓搅动）：`checks/gates/openspec.mjs`（1,912L / 11 调用方，**保留 `checks/gates/openspec.mjs` 作单一公共导出门面**，仅拆私有子模块）、`checks/gates/document-only.mjs`（849L）、`probes/e2e/journey.mjs`（1,019L）、`tools/dev/gui.sh`（844L）、`packages/bizsim-pack/src/cockpit/routes.mjs`（720L）、`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（813L）。
   - **冻结遗留测试**（`cockpit-cases-client.spec.mjs`、`cockpit-settings-client.spec.mjs`）：仅在不得不大量修改旧断言时才拆，且须同步 `checks/test/suite-census.json`、`docs/reference/spec-trace.md` 与 `tests/contracts/README.md`。

### 2.2 别乱拆（保持现状）

- **纯解析深模块**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（972L，0x）与 `ingest-ooxml.mjs`（589L，0x）——小接口、零跨模块耦合、极低热度，硬拆破坏 Locality。
- **单一不变量内核**：`packages/bizsim-pack/src/lib/document.mjs`（654L，0x）——`CHARTER.md` §12 唯一文物文法通道。
- **完整查找矩阵**：`docs/reference/spec-trace.md`（182L / 31.5 KiB）——逐行绑定 `spec-trace.spec.mjs` 的需求证明矩阵，遵循 DSH 原则不截断、不设盲目字数上限。
- **已受控入口与常驻护栏**：`CONTEXT-MAP.md`、`docs/README.md`、`packages/bizsim-pack/scaffold/AGENTS.md`，以及 `R-015` 保护的 Lead 建案前引导与 HITL/状态边界（不因省字破坏命题完整性或 `Evaluate total work`）。

---

## 3. 分期推进排期（P0 / P1 / P2）与并发前提

> **当前并发前提**：`fix-dsh-022-cockpit-round3` 的核心代码提交（`a63c6d69`、`4beb17f6`）已落在当前分支，但 `openspec/changes/fix-dsh-022-cockpit-round3/` 与 `BUG-630..641` 卡片尚未归档，且 `helpers.mjs`/`store.mjs`/`doc-actions.mjs` 已触红 `tests/contracts/client-modules.spec.mjs`。**须先决定是随 Round 3 收尾一并处理 400L 悬崖，还是归档 Round 3 后立刻立卡启动 P0**。

1. **P0 — 拆活跃热点巨石 + 解开 `src/client/` 400 行悬崖**
   - 顺序：① `dsh-whole-client.vitest.ts`（改 `whole-client.vitest.config.ts` + 抽共享装配 + 按域拆 `.vitest.ts`）；② `src/client/` 400L 规则修订与 `shell.mjs` CSS 解压；③ `probes/e2e/dom-replay.mjs` 底座/评估器/场景解耦。
   - 通道：立 `Task` issue → `pnpm openspec:new ... --conforms-to`（守 `R-049`/`R-052`/`R-053`）→ `dsh-find-simplifications` + `/improve-codebase-architecture` + `/codebase-design` → `/implement` 或 `/to-spec` → `/to-tickets` → `/implement-spec`。
2. **P1 — 双侧渐进披露与五大贴顶热点减压**
   - 起手：Round 3 归档后跑一轮 **`/retro`** 实证真实上下文卡点 → 组合 `/writing-for-agents` + DSH `dsh-doc-writing` / `dsh-prose-standard` / `dsh-trim-cot-leakage` / `agent-experience` 治理 `AGENTS.md`、`bug-fix.md`、`dev-environment.md`、`.agents/skills/openspec-explore/SKILL.md` 及运行时 `simulate/SKILL.md`、`COMMUNICATION.md`、`OPERATIONS.md`、`lead/preset.patch.yml`。
   - 验收：过 `presets.spec.mjs`、`doc-contract.spec.mjs`、`pnpm probe:surface-audit`，运行时提示词按 `agent-eval-and-harness.md` 做 `repeat >= 3` 与首轮 prompt token 对比。
3. **P2 — 补齐 Consumer A 观测探针与按需治理冷巨石**
   - 观测补齐：既有 `probes/analyze/surface-audit.mjs` 已覆盖 Consumer B，P2 只需在 `probes/analyze/` 补 1 个只读 **Consumer A** 探针（代码/测试/文档体量 × Git 热点税 × 行密度 + `T-033` 归档足迹，登记进 `probes/analyze/README.md`，严守 `R-051` 仅作 `show`）；持续盯紧 `T-033`（当前 3,514 / 4,000 文件，87.9%）。
   - 冷巨石治理：在下次触及治理门禁或驾驶舱路由时，顺手按门面模式拆分 `checks/gates/openspec.mjs`、`routes.mjs`、`trajectory-diagnose.mjs` 等。

---

## 4. 等待人类拍板的 4 个开放问题

1. **400 行悬崖的立即处置（最紧迫）**：当前 `helpers.mjs`（446L）、`store.mjs`（413L）、`doc-actions.mjs`（402L）已让 `tests/contracts/client-modules.spec.mjs` 标红——是否在 Round 3 收尾前直接启动 400L 规则修订 + `shell.mjs` CSS 分离，还是先临时拆分让 Round 3 归档后再统一改规则？
2. **P0 首张改造卡顺序**：Round 3 归档后，先拆 `dsh-whole-client.vitest.ts`（3,082 KiB 热点税 #1）还是先把 `probes/e2e/dom-replay.mjs`（1,947L）与它合并到同一期 P0 切片？
3. **P1 取证节奏**：在改 `bug-fix.md`、`dev-environment.md` 与 `COMMUNICATION.md`/`OPERATIONS.md` 前，是否先对刚结束的 Round 3 会话跑一次 `/retro` 以实证真卡点？
4. **Skill 升格时机**：是否按 [skill-graduation-blueprint.md](skill-graduation-blueprint.md) 先在 BizSim 与另一个兄弟 DSH 仓跑通一轮四维体检（并验证便携 `<skill-dir>/scripts/scan-surfaces.mjs`），过完 3 条实证门槛后再抽成全局 User-invoked Skill？
