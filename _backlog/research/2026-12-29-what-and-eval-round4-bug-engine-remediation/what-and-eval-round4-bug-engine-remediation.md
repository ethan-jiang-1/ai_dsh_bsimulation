---
topic: what-and-eval-round4-bug-engine-remediation
intent: 在前三轮基础上剥开第四层洋葱，中肯评判二轮独立复核交接建议，用一手 git churn / transcript / 源码证据定位 1,195 个历史 Bug 背后的四重结构生成器，并给出可证伪的四轨道落地蓝图与开工前 Frontier 决策清单（研究阶段，不修改产品代码）
---

# 06 第四轮剥洋葱：关停 1,195 个历史 Bug 的四重结构生成器

> 时点：2026-12-29，HEAD `f6c06737a`（前三轮均已归档；本轮纯研究取证，未改动任何产品代码、`openspec/changes/` 或同日 11:07 残留的未提交脏树）。
> 前三轮：[一轮](../../_archive/research/2026-12-28-what-and-eval-not-how-paradigm-shift/README.md) · [二轮](../../_archive/research/2026-12-28-what-and-eval-round2-root-remediation/README.md) · [三轮](../../_archive/research/2026-12-28-what-and-eval-round3-unanswered-ask/README.md)。
> 一手数据与精确坐标：[2026-12-29-bug-engine-forensics.md](2026-12-29-bug-engine-forensics.md)。
> 外部参照：`~/mattpocock-skills/_for_coding_agents/06-what-and-eval-not-how/`、`~/mattpocock-skills/SCOPE.md`、`~/mattpocock-skills/_faq_on_digest/{10,11,13}_*/`、`~/mattpocock-skills/skills/engineering/codebase-design/SKILL.md`。

## 0. 一句话总判断与不重复边界

**前三轮修好了外皮（接线、oracle 量尺、pending-ask 终态、CLI/skill 公开 seam），但真正持续制造 1,195 个历史 Bug 的四重结构发动机一台都还没关停：** ① 流程上 `defect-class.ts` 机械放行 `input-space-matrix` 却禁止升格资产指向生产代码，造出「伪升格 + 静态猎虫波次」工厂；② 智能体架构上 `preset-lead` 独挂裸 `tool-bash`，同时充当全仓 #1 代码虫窝与 #1 越界通道；③ 硬功夫上真正吸虫的是两处 dev 侧真 YAML 影子解析器（`checks/gates/pack.ts`、`checks/gates/openspec.ts:765-930`；注：`tools/backlog/frontmatter.ts` 是有意保留的扁平卡片头方言，不属于 YAML 1.2 影子解析器）、缺失零依赖边界字段解码 Codec（与已拥有 `ReadResult` 的 `src/lib/read.ts` 互补）与 `R-003` 下的手写 PDF/OOXML 解析器（**不是**文件长度）；④ 下笔改码仍惯性「补 `if` + 叠 `roundN-*` 矩阵」，未建立删除试金石与同变更退测机制。

不重复清单（前三轮已落地，本轮不重做）：

- **一轮 Wave 1–4**：eval 接线修复、`lib/` 38 文件 SCC 单刀坍缩、假 React `client-hooks.ts` 退役、双轴审查包与 `roundN-*` 冻结棘轮。
- **二轮 Phase A1**：`organic-eval-oracle-truth`（panel 分节、basis 行号锁、explain 读源口径、panel canonical writer gold）。
- **三轮**：`eval-pending-ask-terminal`（pending ask 合法终态）、`public-seam-cli`（文本 `bsim check` hints + `basis --write` 投影 `## Sources` + schema hint）、`public-seam-skills`（去 `human/ANSWERS.json` 字面、validator lane 路径、basis sources schema 与 seed 前置）。

同日 11:07 曾残留未提交半成品（`checks/gates/pack.ts` 未加 `yaml` 依赖即 import，以及 `pack-gate-yaml-single-owner` / shadow-parser 研究目录；后续一度被 WIP commit `86a214225` 快照入库）。项目 Owner 已拍板以非破坏方式清理回退工作树（`checks/gates/pack.ts` 恢复至 `f6c06737a` 并移除 superseded 草稿文件），将其有效洞察合并升级进 Track 1（见 §4 决策 #1）。

## 1. 对外部交接评估文档（Round 2 独立复核）的中肯评判

针对外部交接文档 `handoff-round2-assessment-next-steps.md`（对二轮「五大 Bug 工厂」与 Phase B–E 的独立复核），逐条按一手实测取舍如下：

### 有道理、经本轮一手实测证实并采纳的

1. **`source: gate|toolchain` 是发现通道不是根因**：`_backlog/bugs/README.md` 定义如此；但热窗 65 卡中 23 张（35.4%）为 `gate`/`toolchain` 且其中绝大多数真实根因确实落在 `checks/`/`tools/`，元机器自产 Bug 的方向判断成立。
2. **二轮「>600 LOC God-file 导致更多 Bug」的断言未证明——本轮 git churn 实测直接证伪了它**：将历史 `.mjs` 与 `.ts` 合并统计（3,275 commits），`600–999 LOC` 桶反而是全 `src/` 缺陷密度最低的区间（`11.61 fix/KLOC`），`1000+ LOC`（`17.30`）也低于 `200–599 LOC`（`17.94`）和 `<200 LOC`（`27.12`）；`src/lib/state.ts` 仅 89 行却有 28 次 fix commit。决定缺陷密度的不是行数，而是**架构角色（影子解析器、不可信边界手写解码、双写投影、动态 bash 预测）**。
3. **`5,079 LOC` 混入非 bash 守卫且此前未实测真实回收量**：本轮逐段核实（forensics §4），纯 bash 静态仿真可回收 **~3,834 LOC（75.5%）**（`shell.ts` 2,809 + `egress.ts` bash 段 ~1,025），另可回收 **~1,420+ LOC** 纯 bash 静态测试；`egress.ts` 非 bash/共享段 ~557 LOC 与 `role-guard.ts` ~675 LOC 角色隔离守卫须保留。
4. **`openspec.ts`「保留约 7 项」此前无逐函数护产品映射**：本轮已补齐全量映射表（forensics §6），把真正护产品的 ~400–500L 与纯模板表演/手写 YAML 解析明确切开。
5. **`4/21 → 6/21` 样本极弱、无 API Key 时 Phase E（`--ablate`）与任何模型提分宣称必须保持 `BLOCKED`**（严守 `R-054`）。
6. **`organic-neg-control-plain-summary` 夹具 prompt（"draft deck"）与 3 行 `input/BP.md` 错位仍是未开卡小项**，应随 Disease-A 一并修清。

### 没道理或格局过窄、应忽略/超越的

1. **「先做 `checks/gates/pack.ts` 一个小块」把系统性病灶矮化为单点补丁**：同日 11:07 的未提交半成品 `pack-gate-yaml-single-owner` 正是照此只动了 `pack.ts` 一处，却漏掉了 `checks/gates/openspec.ts:765-930`（166L）另一处 dev 侧真 YAML 影子解析器（`tools/backlog/frontmatter.ts` 属有意保留的扁平单行卡片头方言，明确排除），更漏掉了让 **55/65（84.6%）** 近期 Bug 用 `input-space-matrix` 绕过根因消除的制度漏洞（`tools/backlog/defect-class.ts:645-651`）。
2. **「先做 3 个只读 typed verbs 原型」方向偏差**：只读/内环工具 `bizsim_state`、`bizsim_calc`、`bizsim_check`、`bizsim_enter_case` **早已存在**（`src/host/typed-tools.ts` 913L）。W2 真实 transcript 实测证明：只要 `tool-bash` 仍挂在 Lead 上，模型照样通过 `bash` 调了 22 次 `bsim check`、9 次 `bsim status` 及 73 次非 `bsim` 读文件/越界命令。不推进卸载 `tool-bash`，单加几个只读工具根本止不了血。

## 2. 四轴剥洋葱：1,195 个历史 Bug 的真实结构发动机

### 轴 1 · 流程没做对：自造「伪升格 + 静态猎虫波次」工厂

- **违背 `SCOPE.md` 实测失败准入门**：`_backlog/_archive/escape-stats.json` 记录了多轮集中式静态审计猎虫洪峰（如 `2026-12-23` 单日 162 张、`12-04` 99 张、`12-21` 81 张、`12-05` 71 张、`12-09` 68 张、`12-03` 64 张、`12-25` 51 张）。没有真实模型/运行态失败锚定，静态审计天然沿着「影子解析器 + 大治理面」无限挖边角。
- **制度性伪升格漏洞（最刺眼的一刀）**：`tools/backlog/defect-class.ts:645-651` 机械强制非 `mutant` 的 `升格资产` 必须匹配 `tests/*.{spec,e2e,entry,test,vitest}.*`——它**拒绝**指向真正消除根因的生产侧 single-owner / 边界解码器文件，同时放行 `input-space-matrix` 在第 3、4、5 轮无限通关！结果热窗 65 张 Bug 中 **51/65（78.5%）是第 3–5 轮复发**，却有 **55/65（84.6%）凭 `升格: input-space-matrix` 合法关单**（仅 2/65 使用 `single-owner`），亲手制造了 Wave 4 被迫冻结的 `roundN-*` 脆测堆积。
- **元治理重框架倒挂**：`checks/`（21,187L）+ `tools/`（15,964L）+ `probes/`（19,333L）+ `tests/checks/`（29,718L）合计 **86,202 LOC**，是产品 `src+scripts`（72,862L）的 **1.18 倍**、是全部产品规格 `openspec/specs/`（20 份 / 175 条需求 / 2,732L）的 **31.5 倍**；且 dev 侧自己还养了 2 份真 YAML 影子解析器，放大了 `gate`/`toolchain` 自产 Bug。

### 轴 2 · 智能体质量思路根本没想对：Lead 裸 `tool-bash` 是代码 #1 虫窝与智能体 #1 越界通道

- **代码侧失血冠军**：`src/hitl/egress.ts`（42 次 fix，近 14 天 21 次）与 `src/lib/shell.ts`（25/28 commit = **89% fix 率**，近 14 天 18 次）。纯 bash 静态仿真占 **~3,834 LOC**，比整个业务推演数学内核（~3,753 LOC）还大。
- **智能体行为侧实证**（W2 21 份 transcript 全量统计）：119 次 `bash` 调用中，**73/119（61.3%）是非 `bsim` shell 滥用**（`file_read` 44、`dir_or_meta` 23、`inline_script` 4、`file_mutate` 1、`grep` 1），**15/22（68.2%）的 `outside-case` / `ANSWERS.json` / `/tmp` 越界经由 `bash`**，**0/119** 是合法非 `bsim` shell 需求；其余 46 次 `bsim` 调用里 **31 次**只是在重复调用已有 typed tool 的 `check`/`status`！4 个 worker preset 已全部零 `tool-bash`（`R-014`），8 个 Lead skill 也只引用 16 个闭集 `bsim` 动词。
- **按 `06/what-to-evaluate-ai.md` SDK 风格具名 Seam + `codebase-design` 深模块 + `R-019` 单写者原则解法**：不造 16 个浅薄 1-to-1 壳，也不从宿主钩子直写 `state.json`（违背 `R-019` / `CHARTER.md` §2），而是新增 3 个**领域聚合的深 typed host tools**（`bizsim_case` / `bizsim_project` / `bizsim_transition`，与现有 4 个互补成 7 个闭集工具），校验结构化 JSON 参数后以 `execFile(process.execPath, [bsimCliPath, ...canonicalArgv], { shell: false })` 委派给包内规范 `bsim` CLI。零 shell、零引号注入、零逻辑重复、`bsim` 仍为唯一写者且强化 `CHARTER.md` §17（零审批卡）。先用离线确定性全生命周期测试证明零 `bash` 可跑通全链路；Track 3b（卸载 `preset-lead` 的 `tool-bash` 并退役 ~3,834 LOC 在线静态 Bash 仿真代码）显式挂在新触发器 `T-037` 后，待凭据到位跑 `repeat >= 3` 真模型 `organic` 对照无核心回退、`Mb = 0`、越界显著下降后执行。
- **诚实底线**：无 API Key 永远 `BLOCKED`；先修 `plain-summary` 夹具 prompt 错位（Disease A）；交付一键真模型回归命令与极简人工抽验清单。

### 轴 3 · 硬功夫没做对：真吸虫器是「影子解析器 + 缺零依赖 Codec + `R-003` 二进制解析负债」

1. **Dev 侧 2 处真 YAML 影子解析器零借口**：不受 `R-003` 约束，且 `yaml@2.9.x` 已在 `pnpm-lock.yaml` 并与宿主 `vendor/dsh/vendor/include/src/index.ts:34-53`（`schema: 'core'` + `!!js`）同款：`checks/gates/pack.ts`（317L，读 `.patch.yml`）与 `checks/gates/openspec.ts:765-930`（166L，读 `.openspec.yaml`）——全部收敛至 `checks/gates/` 下单一共享 `yaml` 辅助模块。**纠偏声明**：`tools/backlog/frontmatter.ts`（118L）是有意设计的扁平单行 `key: value` 卡片头方言（保留键序、允许 `review_note` 等值内含未加引号冒号），套用严格 YAML 1.2 会损坏在役与归档卡片，明确排除出 Track 1a。
2. **产品侧非 shell 前 4 高频失血热点**：`src/cockpit/routes.ts`（40 fixes，`isRec=20`/`catch=31`）、`src/host/workspace.ts`（39 fixes，`typeof=35`/`isRec=66`/`catch=38`）、`src/cockpit/projection.ts`（31 fixes，`catch=20`）、`src/lib/state.ts`（28 fixes / 89L）及 `src/lib/gates/{pev,panel,final,sources}.ts`（88 fixes）。**纠偏声明**：`packages/bizsim-pack/src/lib/read.ts`（379L）**已拥有** `ReadTextResult` / `ReadJsonResult`（`ok | absent | escaped | corrupt | unreadable`）、`parseJsonObject` 与 `readJsonObject`，禁止另造第二份 `ReadResult`。真正缺失的是与之互补、仅管内存/线协议/JSON 对象字段解码的零依赖 `Parse, Don't Validate` 模块（拟新增 `decode` 模块，落位 `packages/bizsim-pack/src/lib/`，提供 `plainObject`/`ownProp`/`strictString`/`nonEmptyString`/`finiteNumber`/`integerInRange`/`enumOf`/`booleanField`/`stringArray`/`DecodeResult<T>`），用来治理 `loose-value-coercion`（26）、`prototype-key-lookup`（4）与 `error-detail-leak`（5）三类高频复发。
3. **诚实面对 `R-003` 的制度代价**：`src/lib/ingest-pdf.ts`（1,637L，近 14 天 11 次 fix，`hostile-format-heuristic-parse` 第 4 轮）与 `src/lib/ingest-ooxml.ts`（897L）不是 `decode.ts` 能治好的——它们本质上是零依赖约束下的手写二进制格式解析器。短期停止对其发动假设性静态 fuzz 猎虫波次（守住 best-effort + 可读性回执契约）；是否重开 `R-003` 留作独立 `class: protected` 决策。

### 轴 4 · 下笔改代码思路没做对：从「局部 `if` + 叠 `roundN` 矩阵」转向「删除试金石 + 同变更退测」

- `tests/` 共 141,043 LOC，其中 `tests/checks/` 占 29,718L（21.1%）、`roundN-*` 31 文件 / 7,228L、`coverage/internals/edge-cases` 6 文件 / 4,066L、`tests/hitl/` 4,639L。注：`tests/helpers/real-react.ts` 的 11 文件 / 17,884L 已运行真 React 19 + jsdom，不预设为坏账，仅按实际重复度评估与 `dsh-whole-client`（6,277L）的边界。
- 改码建立三条硬纪律：① **改前过 Deletion Test**（先问能否删掉影子 owner 或坏 seam，而非在坏 seam 上再补第 N 个 `if`）；② **排障先立 2 秒必红公开 Seam 循环**，不拿事后 `prove-red` 顶替诊断循环；③ **同变更退测**：每消除一个影子解析器或坏 seam，在同一 change 内把有效断言迁回领域公开 Seam、整文件删除对应 `roundN-*` 并缩减 `ROUND_TEST_ALLOWLIST`。

## 3. 四轨道可证伪落地蓝图（已晋升为 4 张 `待落地` Issue，串行交由 `/goal` 推动）

| 轨道 | Issue / Change（严格串行） | 核心动作与可证伪 Exit Criteria | 授权级别 |
|---|---|---|---|
| **Track 1**（立即可动 · 最高 ROI） | [2026-12-29-round4-dev-yaml-and-real-escalation](../../_archive/issues/2026-12-29-round4-dev-yaml-and-real-escalation.md)：`dev-yaml-single-owner` → `defect-class-real-escalation` | `1a`：替换 `checks/gates/pack.ts` 与 `checks/gates/openspec.ts:765-930`（明确保留 `tools/backlog/frontmatter.ts` 扁平卡片头方言），统一改走 `checks/gates/` 共享 `yaml` devDependency 封装（`schema: 'core'` + 宿主同形 `!!js`），回归全绿。<br>`1b`：允许 `single-owner` 等结构升格指向真实生产/门禁/工具 owner 文件；将 `input-space-matrix` 封顶在第 2 轮（`actual >= 3` 拒绝）；在 `openspec/methods/bug-fix.md` 与 `_backlog/AGENTS.md` 写入实测失败准入门；迁入并删除两份 `round8-*` 测试、缩减 `ROUND_TEST_ALLOWLIST` 2 项。 | 非 `protected`（`skip_specs` / tooling，独立 `subagent` 审查 `checks/gates/` 与 `tools/`） |
| **Track 2**（硬功夫基础件） | [2026-12-29-round4-boundary-decode-codec](../../issues/2026-12-29-round4-boundary-decode-codec.md)：`zero-dep-boundary-decode-codec` | 新增零依赖 `decode` 字段解码模块（落位 `packages/bizsim-pack/src/lib/`，与 `packages/bizsim-pack/src/lib/read.ts` 的 `ReadResult` 严格互补不重复），迁入 `src/host/workspace.ts`、`src/cockpit/routes.ts`、`src/cockpit/projection.ts`；保持 `src/lib/` DAG 无环，迁入并删除 `tests/lib/cockpit/round8-cockpit-truth.spec.ts`、缩减 `ROUND_TEST_ALLOWLIST` 1 项。 | 非 `protected`（`skip_specs: true` + `x-conforms-to`） |
| **Track 3a**（最大智能体与架构杠杆） | [2026-12-29-round4-lead-deep-typed-tools](../../issues/2026-12-29-round4-lead-deep-typed-tools.md)：`eval-plain-summary-fixture-truth` → `lead-deep-typed-tools-zero-bash-loop` | `3a-1`：修 `organic-neg-control-plain-summary` 夹具 prompt 与 `input/BP.md` 错位（不碰 `legacy` 与 `PINNED_LEGACY_SHA`）。<br>`3a-2`：新增 3 个领域聚合深 typed host tools（`bizsim_case` / `bizsim_project` / `bizsim_transition`，与现有 4 个合成 7 工具闭集），校验参数后以 `shell: false` 的 `execFile` 委派规范 `bsim` CLI（严守 `R-019` / `CHARTER.md` §2）；新增确定性零 `bash` 全生命周期测试；在 `openspec/triggers.md` 登记 `T-037`（Track 3b 卸载 `tool-bash` 与退役 ~3,834L 仿真器的可观察触发器）。 | `3a-1`：`skip_specs`；`3a-2`：contract（双 capability 窄 delta）；`3b` 受 `T-037` 与真模型 `repeat >= 3` 实测门控 |
| **Track 4**（治理与测试真减法） | [2026-12-29-round4-governance-and-test-subtraction](../../issues/2026-12-29-round4-governance-and-test-subtraction.md)：`openspec-gate-ceremony-trim` → `test-debt-real-subtraction` | `4a`：按 forensics §6 逐函数映射守死 9 类核心护产品/宪章检查与 `protected` 人工审批，裁剪零产品保护价值的纯模板表演校验，目标 `openspec.ts` + `openspec-flow.test.ts` 合计净减 >= 500 LOC。<br>`4b`：按 Expand–Migrate–Contract 将 `roundN-*` 从 31 文件降至 <= 12 文件（净减 >= 60%），迁出并删除纯覆盖率/内部凑数测试（净减 >= 2,000 LOC），固化 `T-028` 定期减法节奏。 | 非 `protected`（独立 `subagent` 审查 `checks/gates/`） |

**显式不打包进 Track 1–4 的人类门控项**：

- 有凭据 `repeat >= 3` 真模型 `organic` eval（当前 `DEEPSEEK_API_KEY` / `DSH_API_KEY` 未设 → `BLOCKED`）、`T-037`（Track 3b 卸载 `tool-bash`）、`R-062` 提示词消融瘦身、`T-023` 真人 L4 走查。
- `R-003` vs `ingest-pdf.ts` / `ingest-ooxml.ts`（维持 `R-003` 不动；如需重开须另立 `class: protected` 变更）。

## 4. Owner 终局决策（已定案并执行晋升）

1. **同日 11:07 残留草稿处置（已执行）**：非破坏清理回退工作树（`checks/gates/pack.ts` 恢复至 `f6c06737a` 并移除 superseded 草稿，WIP commit `86a214225` 保留在历史中），将 `checks/gates/pack.ts` 连同 `checks/gates/openspec.ts:765-930` 合并纳入 **Track 1a** 一次性以单一共享 `yaml` 封装干净落地。
2. **Track 1–4 范围与串行顺序（已晋升）**：全批按 **Track 1 → Track 2 → Track 3a → Track 4**（共 7 个有界 OpenSpec change，严格一次 1 个活跃 change）晋升为 4 张带完整 `## OpenSpec 落点` 与 `## Change map` 的 `待落地` Issue，交由 `/goal` 串行按 OpenSpec 流程落地。
3. **Lead 深 typed host tools 与 `tool-bash` 退役节奏（已定案）**：Track 3a 采用 `execFile(..., { shell: false })` 委派 `bsim` CLI（严守 `R-019` / `CHARTER.md` §2 单写者契约），以离线零 `bash` 全生命周期测试证明闭环；Track 3b（卸载 `tool-bash` + 退役 ~3,834 LOC 仿真器）挂在新触发器 `T-037`（有凭据 `repeat >= 3` 真模型 `organic` 实测无核心回退、`Mb = 0`）之后。
4. **`defect-class.ts` 封顶与实测准入门（已定案）**：在 Track 1b 中封顶 `input-space-matrix` 于第 2 轮（`actual >= 3` 拒绝），允许 `single-owner` 等结构升格指向真实生产/门禁/工具源码文件，并在 `openspec/methods/bug-fix.md` 固化 Matt `SCOPE.md` 实测失败准入门（停办无实测锚定的静态猎虫波次）。
5. **`R-003` 与 `ingest-pdf.ts`（已定案）**：维持 `R-003` 不动，将 `ingest-pdf.ts` / `ingest-ooxml.ts` 定性为 best-effort + 可读性回执、停止假设性 PDF fuzz 猎虫波次。
