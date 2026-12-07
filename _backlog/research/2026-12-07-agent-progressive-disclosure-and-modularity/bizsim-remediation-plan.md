---
topic: 2026-12-07-agent-progressive-disclosure-and-modularity
intent: 将泛化手册的 4 个本地槽位填入 BizSim 本仓宪章、vendor/dsh 原语基座与门禁约束，给出具体文件的拆/留清单、各期 Skill 合流调用法、P0/P1/P2 排期与待拍板问题
---

# BizSim 落地方案：4 槽本地适配与 P0/P1/P2 改造路线

> 适用范围：**BizSim 本仓实例（Repo-Specific · 活文档）**——对应 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 8 节“4 槽本地适配”在本仓的填表实例，消费 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 的体检结果。其他 DSH 仓可将本页视为“填表样例”。
> **方法与 Skill 依赖**：下表每期引用的 Matt 工程 Skill、上游 `vendor/dsh` 原生治理 Skill 及宿主 6 大原语（包括无外部安装时的兜底路径）均完整定义在 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) 第 2–3 节；跨仓抽象升格方案见 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)。

---

## 1. 本仓 4 个本地槽位填表（Adapter Slots Instantiation）

| 泛化槽位 | BizSim 本仓真实载体 | 本仓既有门禁 / 宪章 / 上游底座绑定 |
|---|---|---|
| **Slot 1：运行时载体与预算** | `packages/bizsim-pack/presets/`（5 角色 patch + 11 个 skill）、`packages/bizsim-pack/scaffold/`（案件入口与参考册）、`packages/bizsim-pack/cordis.patch.yml` | `tests/contracts/presets.spec.mjs`（6,200 B / 16,500 B / 2,200 B 常驻天花板）；`tests/contracts/doc-contract.spec.mjs`（`packages/bizsim-pack/scaffold/AGENTS.md` <= 60 行 / 500 词）；`openspec/rejected/agent.md` 的 `R-015`/`R-018`；**宿主基座**：`vendor/dsh/packages/bundle/base/cordis.patch.yml`（`dsh-base`）已原生挂载 `agent-instructions`、`tool-skill`、`spill-local`、`spill-policy`、`compaction-tool-result-pruner`、`tool-fs`、`ptc-runtime-node`，禁止在本仓重造截断/溢写轮子 |
| **Slot 2：开发文档与权威层** | 根入口 `AGENTS.md` / `CHARTER.md` / `CONTEXT-MAP.md` / `docs/README.md`；四象限权威层 `openspec/`（`specs/`、`rejected/`、`triggers.md`、`policies/`）与 `.agents/skills/` | `CHARTER.md` §7–§8；`checks/gates/process.mjs`、`checks/gates/doc-maps.mjs`、`checks/gates/docs-links.mjs`、`checks/gates/rejected.mjs`、`checks/terms.mjs`；`openspec/rejected/repo.md` 中的 `R-047`/`R-048`/`R-058`；同步借鉴 `vendor/dsh/docs/AGENTS.md`“只卡常驻不卡完整参考、保命题完整、Relocate→Condense→Raise” |
| **Slot 3：纯重构通道与基线棘轮** | 提案与变更落地通道 `pnpm openspec:new <change> --issue <card> --conforms-to <cap>::<req>`；源码与测试树 `packages/bizsim-pack/src/`、`checks/`、`probes/`、`tests/` | `R-049`（禁按文件/层拆分 OpenSpec change，纯重构走 `x-conforms-to`）；`R-051`（`checks/`=judge、`probes/`=show、`tools/`=operate 单一动词）；`CHARTER.md` §4/§11 与 `R-052`；`R-053`（禁松动 `checks/quality/complexity-budget.json`、`checks/quality/coverage-baseline.json`、`checks/mutants/baseline.json`、`checks/test/suite-census.json`）；客户端同步更新 `packages/bizsim-pack/src/client/README.md` 与 `pnpm build:client`；对照 `vendor/dsh/.oxlintrc.json`（`@stylistic/max-len: 140`）与 `vendor/dsh/.jscpd.json` |
| **Slot 4：运行时行为评测与代谢** | `openspec/policies/agent-eval-and-harness.md` 与 `vendor/dsh/` 原生回放/快照原语 | `CHARTER.md` §14 与 `R-054`（行为宣称须固定三元组并跑 `repeat >= 3`，禁用 `n=1` 或未校准同族 Judge 充当阻断门禁；运行时提示词同步走 `KV Cache` 前缀稳定与 `Stress-test & Strip` 规则代谢） |

---

## 2. BizSim 具体文件「真该治」vs「别乱拆」清单

### 2.1 真该治（Matt × `vendor/dsh` 合流动作）

| 目标载体 | 问题性质 | 推荐合流 Skill & 改造动作 |
|---|---|---|
| `tests/contracts/dsh-whole-client.vitest.ts`（4,408L / 15x）及 `tests/contracts/cockpit-settings-client.spec.mjs`、`tests/contracts/cockpit-cases-client.spec.mjs` 等千行契约测试 | 热测试巨石（混装多主题） | 先用 DSH `dsh-find-simplifications` 清理重复/无效装配义务，再由 **`/improve-codebase-architecture`（显式点名这批测试文件）+ `/codebase-design`** 抽出共享 DSH `TestClient` / `RemoteMock` 装配深模块，最后按正交 UI 契约域拆文件并保持 `suite-census.json` 与 `executed_tests > 0` 诚实对接 |
| `checks/gates/openspec.mjs`（1,912L / 51 函数 / 11 调用方） | 控制面巨石（6+ 职责平铺） | `dsh-find-simplifications` + **`/improve-codebase-architecture` + `/codebase-design`**：**保留 `openspec.mjs` 作为唯一公共导出门面**（不改 11 处调用方），仅按子检查域拆出内部私有模块（`CHARTER.md` §4 / `R-052`） |
| `probes/e2e/dom-replay.mjs`（1,588L / 3x）、`checks/gates/document-only.mjs`（849L）、`probes/e2e/journey.mjs`（1,019L）、`tools/dev/gui.sh`（844L） | 探针/门禁/脚本巨石 | `dsh-find-simplifications` + **`/improve-codebase-architecture` + `/codebase-design`**：先剥离 Chrome/CDP 生命周期底座与纯函数几何评估器，再按页面回放场景解耦 |
| `openspec/methods/bug-fix.md`（479L）、`docs/engineering/dev-environment.md`（351L）、`.agents/skills/openspec-explore/SKILL.md`（356L） | 二跳长文档与仓级技能偏肥 | **`/retro`**（跑一轮会话定位卡点）+ **`/writing-for-agents`** + DSH **`dsh-doc-writing`**（Relocate→Condense→Raise）+ **`dsh-prose-standard`**（保命题完整）+ **`dsh-trim-cot-leakage`**：主文件只留主干步骤与分支指针，排障/对抗清单/细则按分支下沉，也可借鉴 `dsh-doc` 41 行路由 + `references/` 格局重构过长仓级技能 |
| `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`（18L / 2,680 B）、`packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md` 与 `OPERATIONS.md`、`presets/lead/preset.patch.yml`（94.4% 满） | 运行时高密单行 + 混装参考册 + 常驻余量枯竭 | **`/writing-for-agents`** + DSH **`agent-experience`**（`Evaluate total work`）+ **`/retro`**（跑真 run 后）：展开过密单行补清完成判据；按 `zh`/`en` 分支披露沟通模板；裁剪可从 `bsim --help` 现查的重复命令说明；核查可否用 `dsh-agent-instructions` 按子目录触达延迟加载或用 `ctx.tools.restrict()` 按阶段收窄工具集；按 `agent-eval-and-harness.md` §4 对常驻规则做 `Stress-test & Strip` |
| `packages/bizsim-pack/src/cockpit/routes.mjs`（720L）、`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（813L）、`packages/bizsim-pack/src/client/shell.mjs`（最长 1,160ch）与 `tests/contracts/client-modules.spec.mjs`（400L 规则） | 多职责耦合 + 400L Goodhart 副作用 | `dsh-find-simplifications` + **`/improve-codebase-architecture` + `/codebase-design`**：拆分 `routes.mjs` 与 `trajectory-diagnose.mjs`；参照 `vendor/dsh/.oxlintrc.json`（`@stylistic/max-len: 140`）与 `vendor/dsh/.jscpd.json` 演进 `src/client/` 守卫，根治超长 CSS 单行压行与字典浅拆 |

### 2.2 别乱拆（保持现状）

- **纯解析深模块**：`packages/bizsim-pack/src/lib/ingest-pdf.mjs`（972L）与 `packages/bizsim-pack/src/lib/ingest-ooxml.mjs`（589L）——外部接口极小、极低改动热度，硬拆会破坏 Locality；
- **单一不变量内核**：`packages/bizsim-pack/src/lib/document.mjs`（654L）——`CHARTER.md` §12 指定的唯一文物文法通道，拆碎会分散文法约束；
- **已受控入口链**：`AGENTS.md`、`CHARTER.md`、`CONTEXT-MAP.md`、`docs/README.md` 与 `packages/bizsim-pack/scaffold/AGENTS.md`；
- **必须常驻的安全护栏**：`R-015` 明确禁止把 Lead 建案前引导削成两行空壳，或将关键 HITL/状态边界藏进弱指针后；同时绝不为了压缩表面字数而破坏命题完整性（`dsh-prose-standard`）或增加模型来回搜读次数（`agent-experience` 的 `Evaluate total work`）。

---

## 3. 分期推进排期（P0 / P1 / P2）与并发前置约束

> **并发时机约束**：工作区当前存在活跃变更 `fix-dsh-022-cockpit-round3`（正在修改 `tests/contracts/dsh-whole-client.vitest.ts`、`packages/bizsim-pack/src/host/workspace.mjs`、`packages/bizsim-pack/src/client/surfaces/actions.mjs` 等）。**任何 P0 拆分必须在该变更收尾合入后再另立卡片实施**。

1. **P0 — 开发智能体立刻减负（先减法、再重组热点巨石）**
   - 起手组合：DSH `dsh-find-simplifications` + Matt `/improve-codebase-architecture`（点名 `dsh-whole-client.vitest.ts`、>2,000L cockpit tests、`checks/gates/openspec.mjs`）+ `/codebase-design`；
   - 落地通道：新建 `Task` 类 issue 卡 → `pnpm openspec:new ... --conforms-to`（遵守 `R-049`/`R-052`/`R-053`）→ `/implement` 或 `/to-spec` → `/to-tickets` → `/implement-spec`。
2. **P1 — 双侧文档渐进披露与运行时余量代谢**
   - 起手组合：`fix-dsh-022-cockpit-round3` 收尾后先跑一次 **`/retro`** 采集真实上下文摩擦，再组合 **`/writing-for-agents`** + DSH `dsh-doc-writing` / `dsh-prose-standard` / `dsh-trim-cot-leakage` / `agent-experience` / `dsh-doc` 路由样板重构 `openspec/methods/bug-fix.md`、`docs/engineering/dev-environment.md` 与运行时 `simulate/SKILL.md` / `reference/{COMMUNICATION,OPERATIONS}.md`；
   - 验收门槛：遵守 `tests/contracts/presets.spec.mjs` 字节天花板与 `openspec/policies/agent-eval-and-harness.md`（必要时补 `repeat >= 3` 对照与首轮 token 对比）。
3. **P2 — 架构深化、反 Goodhart 规则演进与观测探针**
   - 起手组合：`dsh-find-simplifications` + `/improve-codebase-architecture` + `/codebase-design` 治理 `src/client/` 400L 规则畸变（引入类似 `@stylistic/max-len` 的行宽约束替换死卡行数）、拆分 `routes.mjs`、`trajectory-diagnose.mjs` 与 `dom-replay.mjs`；
   - 观测完善：在 `probes/analyze/` 新增只读“体量 × Git 热度 × 行密度”巡检探针（遵守 `R-051` 仅作 `show`），并持续跟踪 `openspec/triggers.md` 中的 `T-033`（当前 3,514 / 4,000 文件，已达 87.9%）。

---

## 4. 等待人类拍板的 4 个开放问题

1. **P0 起手优先顺序**：`fix-dsh-022-cockpit-round3` 收尾后，先拆“热测试巨石”（`dsh-whole-client.vitest.ts`）还是先拆“门禁巨石”（`checks/gates/openspec.mjs`）？
2. **400 行规则处置**：是否同意借鉴 `vendor/dsh/.oxlintrc.json`（`@stylistic/max-len: 140` + 无单文件行数一刀切）修订 `tests/contracts/client-modules.spec.mjs` 的 400 行硬红线，根治 `shell.mjs` 压行畸变？
3. **P1 取证时机**：在动二跳文档和运行时参考册前，是否先用刚收尾的开发会话跑一次 `/retro` 实证真卡点，再敲定 P1 拆分清单？
4. **Skill 升格时机**：是否按 [skill-graduation-blueprint.md](skill-graduation-blueprint.md) 先在 BizSim 与另一个兄弟 DSH 仓完成一轮实跑验证（并沉出只读采集脚本），过完 3 条实证门槛后再抽成跨仓 User-invoked Skill？
