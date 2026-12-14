---
topic: single-agent-harness-borrowing
intent: 面向 ai_dsh_bsimulation 的生产态研发 Harness 与运行态 BizSim 插件 Harness，以 DSH-First 与 781 条历史 Bug 教训为约束，系统提出从 single-agent-engineering 借鉴的高杠杆质量架构、显式克制边界与分波路线图
---

# `single-agent-engineering` 跨系统借鉴研究：强化 `ai_dsh_bsimulation` 生产态与运行态质量

> **配套材料**：
> - **实盘实验与硬决策总表见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md)**（Exp 1–8 对 `0.6.4` 与 `vendor/dsh` 的零篡改实盘验证、全 5 角色与 30 条真实 Bash 修复原型实证、**「补充 / 剔除 / 更新」三张硬决策表**与 **6 张 85%–95% 可行收敛蓝图**）；
> - 原生盘点与历史考古见 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md)（`vendor/dsh` 原生能力实证图谱 + Git 历史四波 781+ 漏网 Bug 根因）；
> - 上游逐章全量审计见 [upstream-mechanism-audit.md](upstream-mechanism-audit.md)（`single-agent-engineering` 及其全部直链上游 `RE-01..RE-51` 章节的 1:1 证据边界台账）；
> - 同仓三轮前置逃逸复盘：[`why-bugs-escape`](../../_archive/research/2026-11-13-why-bugs-escape/2026-11-13-why-bugs-escape.md)、[`post-ux-escape-autopsy`](../../_archive/research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md) 与 [`escape-after-750-780`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md)。

---

## §1 研究总纲：双系统定位 × `DSH-First` 原则 × 历史 Bug 反哺

### 1.1 两套系统在本仓里的精确分工

讨论「质量借鉴」前，必须严格区分本项目同时维护的两套边界不同的系统——绝不能用生产态工具去硬套运行态，也不能拿运行态指标掩盖生产态盲区：

| 维度 | **系统一：生产态研发 Harness（Dev / R&D Harness）** | **系统二：运行态 BizSim 插件 Harness（`packages/bizsim-pack/`）** |
|---|---|---|
| **被控对象** | 写代码/改门禁/改 Skill 的 **Coding Agent & 人类工程师** | 加载进 DSH 后真实运行商业推演的 **Lead + 4 名只读/窄写子代理**（`analyst`、`critic`、`panelist`、`validator`） |
| **对应 `RE-21` 架构阶梯** | 全仓协同研发防线（[`AGENTS.md`](../../../AGENTS.md)、[`CHARTER.md`](../../../CHARTER.md)、`openspec/`、32 门禁、多车道回归） | 典型的 **`L2` 单写者 + 短命隔离工具子代理**（`lead` 唯一写 `bsim`/总账，`maxDepth: 1`，无 Agent Teams，响应式唤醒 `R-016`） |
| **已有强势底座（守住不重造）** | 32 道注册门禁（`checks/gates/index.ts`）、3 基线防放松（`checks/quality/baseline-guard.ts`）、62 个手写变异体（`checks/mutants/run.ts`）、`write-fence-matrix.spec.ts` / `transaction-matrix.spec.ts`（`0.6.4` 新落矩阵）、短输出/超时看门狗（`tools/dev/run-silent.sh`）、分路径提交/推送闸（`.githooks/pre-commit`、`tools/dev/pre-push.ts`）、L3.5 `probes/eval/`（`Rc`/`Mb=0`/Minefield/ECG/`first-attempt` vs `final`/`pass@k`/`pass^k`/`--self-check`）、整客户端 66 插件挂载 + `fast-check` | `bsim` CLI 单写者原子状态机（`R-019`、`0.6.4` 已修 `BUG-781..792` 11 写点）、基于 Parnas 外置思想的 `state.json`/`CURRENT.md`/`DECISIONS.md` 持久化、3 个 `{ when }`+单调 `tools.guard()` 类型化工具（`packages/bizsim-pack/src/host/typed-tools.ts`）、`egress.ts` 11 个受保护文件与受限网络/Shell 围栏、独立 `validator`/`panelist` 盲审分工 |
| **核心质量失守点（实证）** | 同族 Bug 跨四波爆发（`mutant=0`、`entry=1`、`0.6.4` 后真实 Bash `ParseGap` 仍穿透 **10 处**）；32 门禁热缓存下主要空耗在 `node-next-types` / `export-jsdoc`（307 跑 0 失败仍占 ~5s）与 `openspec` / `docs-links` 摩擦；写码 Agent 共享 Code/Test/Checks 写权；`oracle.ts` 漏计 `bizsim_calc` 且对 `isError: true` 失败调用误判绿、正则含 6 个幽灵公式 ID；`SKILL.md` / Tool / Eval 缺联动与压缩切片；`$0` `dsh-llm-replay` 未规模化 | Exp 8 实测全 5 角色 **11/11 越权穿透**（`panelist`/`validator` 盲读、4 子代理乱写、Lead 代写 `VALIDATE.md`/verdicts、H2 前写 `FINAL.md` 与调 `present`）；`egress.ts` 挂在可被 `{ prepend: true }` 覆写的 `tools/pre-execute`；`dsh-repeat-tool-reminder` 对变参连败 5/5 静默且 `dsh-tool-bash` 失败返回 `isError: false`；`CURRENT.md` 缺 `systemPrompt.context` 重锚；12 份 `SKILL.md` 对 `bizsim_*` **0 次提及** |

### 1.2 从 `MODEL.md` 映射到本仓的三级借鉴梯（DSH-First Ladder）

对照 `ai_dev_harness_testing/MODEL.md`（四正交轴 × 七条破产假设 × 适配五问）与本仓 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) 盘点，一切外部借鉴必须按**严禁重复造轮子**的三级次序筛选：

1. **Tier 1 · 直接挖潜 `vendor/dsh` 原生能力（零新外部包、零平行事实源）**：先吃满 DSH 已写好的单调 `ctx.tools.guard()`、`{ when }`、`ctx.tools.restrict()`、`ctx.systemPrompt.context(...)` 压缩自动重锚、`dsh-sandbox-policy`、`ctx.sessionQuery`，以及 `dsh-llm-replay` / `dsh-llm-mock-server` / `dsh-session-snapshot`。
2. **Tier 2 · 仅在 `vendor/dsh` 原生有意留白处由本仓轻量补充**：原生不涵盖 BizSim 业务语义与研发 Anti-Gaming，这些正是高 ROI 补口——如 `ParseGap` 差分、`RES-REM` 权限变异、策略拒绝快失败 & 非等价重试熔断、Agent 工件静态预检、动态 `SKILL.md` 回归、三域防作弊与抑制注释治理。
3. **Tier 3 · 显式克制与拒借**：凡与 [`openspec/rejected/`](../../../openspec/rejected/README.md)（`R-014..R-058`）、[`CHARTER.md`](../../../CHARTER.md) 或本地单用户插件定位相冲突的重武器，坚决拒绝（见 §5）。

---

## §2 实证发现的 7 处一手源码盲区（源码 × 历史 Bug × 上游理论交叉锁死）

以下 7 处问题均经 `0.6.4` 一手源码、Git 四波考古及 Exp 1–8 实盘运行核实（完整数据与修复原型见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md)）：

1. **盲区 1（运行态）｜`egress.ts` 可被前插覆写，且全 5 角色 11 项越权未接入 DSH 单调 `ctx.tools.guard()`**：
   - `packages/bizsim-pack/src/hitl/egress.ts`（L190–263）仅护 11 个文件且挂在 `ctx.on('tools/pre-execute')`（`packages/bizsim-pack/src/index.ts` L397）。**Exp 2 PoC 2A 实证**：注入 `{ prepend: true }` 返回 `{ kind: 'allow' }` 即可 **100% 绕过**该围栏；而 `ctx.tools.guard()` 在 `pipeline.ts` L214 同步且单调地执行，带深冻结 `exec.arguments`、`exec.agent` 与 `exec.parent`，前插 `allow` 亦无法覆盖（`typed-tools.ts` 已在用该原语）。
   - **Exp 8 全角色实盘穿透实证**：通读 5 份 `preset.patch.yml` 证实 4 个子代理（`analyst`、`critic`、`panelist`、`validator`）**全部不挂 `tool-bash`**（其中 `panelist` 与 `validator` 仅挂 `tool-fs` 与 `tool-skill`）。但在 `0.6.4` 下，**11/11 跨角色攻击全部 `UNBLOCKED!`**——不仅包括 Lead 写 `VALIDATE.md`/`panel/verdicts/*`、`validator` 读 `EXECUTE.md`/`verdicts`、H2 前写 `FINAL.md` 或调 `present`，还包括 **`panelist` 偷读邻席 `panel/verdicts/cfo.json`** 以及 `analyst`/`critic`/`panelist`/`validator` 越权写入任意 case 目录文件。Exp 8 进一步用 45 行同步 `ctx.tools.guard()` 实测实现 **11/11 全拦 + 6/6 正例全通**（注意须抽单一纯函数挂进 `ctx.inject(['tools'], ...)` 避免双重求值，并给 5 套 `apply()` 假 `ctx` 单测同步补 `tools.guard` 桩）。
   - **对应上游与历史**：`RE-12 Ch.05` RV 实证（IBM 175 局终态全过中 `92.6%` 含过程偏差）+ `RE-51 Ch.05`（*Markdown Is Not a Firewall*）。

2. **盲区 2（生产态 / Eval 验证器）｜`probes/eval/oracle.ts` 实证存在 3 个 True Bug + 幽灵公式表**：
   - **Exp 3A 在 live `oracle.ts` 实测抓出 3 个真缺陷与 1 份幽灵公式正则**：
     - ① **False Red**：Lead 遵循 `typed-tools` 规范调用 `bizsim_calc` 并引用结果时，`oracle.ts` L505/L523 仅查 `bashCommands.some(c => SHELL_CALC_RE.test(c))`，**直接判 `ok: false`**；
     - ② **False Green（`calc` 与 `read`）**：`bash ./bin/bsim calc --write` 报错（`isError: true, exit code 2`）及 `read(BASIS.md/sources.json)` 报错 ENOENT（`isError: true`）均被 `oracle.ts` **放绿 `ok: true`**——ECG 从未校验 `!call.result?.isError`；
     - ③ **幽灵公式表**：L27 `SHELL_CALC_RE` 硬编码 6 个 ID（`cac_ltv` 等）在 [`what-if.ts`](../../../packages/bizsim-pack/src/shared/what-if.ts) `SHARED_FORMULAS` 中 **0 个存在**，真实 5 个公式（`revenue`, `cac`, `ltv`, `runway`, `human_efficiency`）反而全漏；
     - ④ `--self-check` 实跑虽通过 19 切片 + `dsh-sdk-replay`，但缺 `RE-31 Ch.07` / `RE-51 Gate 05` 要求的**多写副作用变异与吞错负例探测**（`actual_write_count != expected_write_count`、重复 `DEC-*`/`SRC-*`）。

3. **盲区 3（生产态 / 变异、测试与门禁错配）｜62 变异体偏斜 + `0.6.4` 后真实 `ParseGap` 仍穿透 10 处 + 热缓存门禁税**：
   - `0.6.4` 虽新增 [`tests/hitl/write-fence-matrix.spec.ts`](../../../tests/hitl/write-fence-matrix.spec.ts) 与 [`tests/lib/run/transaction-matrix.spec.ts`](../../../tests/lib/run/transaction-matrix.spec.ts)，但 **Exp 1 & 6A 实测 `answersWriteDecision` 对照真实 `/bin/bash -c` 仍漏放 10 条真实篡改（`work/../state.json`、`cd work && cp ... ../state.json`、`<RUN>/state.json`、`cp -a work/. .`、`python3 -m json.tool ...`、`sed -n '1wstate.json'`、`1<> state.json`）并误杀 2 条引号注释命令**（`I1` 修复原型已将 30 条测试压至 **`FN=0, FP=0`**）。
   - **Exp 5 & Exp 7 实测**：62 个变异体集中在旧核心（`document.ts` 8、`document-only.ts` 6、`write.ts` 4、`paths.ts` 3、`case-ops.ts` 3、`routes.ts` 3），而 **`typed-tools.ts` / `state.ts` / `ledger.ts` / `ingest-ooxml.ts` / 业务 `commands/*` / 5 角色 `RES-REM` 全为 0**、`egress.ts` 仅 1 个；`mutants/run.ts` 已具 parallel worktree 池（全量 44.7s），增加按改动文件筛选后可进 `pre-push.ts`；`12-06..12-13` 曲线也证实离开强约束 authors 立刻退回点状 `.spec.ts`（`12-09` 67/68 为 `spec`、`0` 为 `wholeClient`）。
   - 同时在 **Exp 7** 热缓存 `tsc` 分解中：`tsconfig.scripts.json` 增量仅 `1.34s`，因此 `307` 跑 **`0` 失败**的 `node-next-types`（实测 `3.84s`）与 `export-jsdoc`（实测 `1.05s`）加 `openspec`（`3.05s`, 41.2% 失败）共同主导 `verify:fast` 关键路径——必须做**剔除与降级**，严禁再堆新门禁。

4. **盲区 4（生产态 / Anti-Gaming）｜写码 Agent 共享三域写权 + 基线宽容债（含两项诚实修正）**：
   - Coding Agent 同时保有 `packages/bizsim-pack/`、`tests/` 与 `checks/` 写权；`baseline-guard.ts` 带 `BSIM_ALLOW_BASELINE_RELAX` 逃生阀（L22），CI 缺机制拦“改源码同步弱化断言”（`RE-41 Ch.06`）。
   - **Exp 7 诚实修正**：逐条核查 `packages/` 下 **41 处** `bizsim-lint-allow`（`28` `no-raw-case-fs`、`11` `no-silent-error-collapse`、`2` `no-md-structure-rederive`；`static-shapes.ts` 已禁 `@ts-*`/`oxlint-disable`/`v8 ignore`/`jscpd:ignore`），**41/41 均有单行理由且无全文件盲豁免**，其中 **11 处**随 `ctx.sessionQuery` 迁移自然消除；同样 [`tests/contracts/dsh-client-contracts.spec.ts`](../../../tests/contracts/dsh-client-contracts.spec.ts) 已建 TS AST 边界扫描且已有 5 份 `dsh-whole-client-*.vitest.ts`，只需冻结在旧 `makePluginCtx` 套件上新增 DSH 交互回归、而非全盘否定既有单测；同时 `coverage-baseline.json` 仍允许宿主 `806` 行、客户端 `354` 行未覆盖债需阶梯压降。

5. **盲区 5（生产态 + 运行态 / 技能、Typed-Tools 三轨失联与压缩断崖）**：
   - **Exp 4C 实测**：12 份 `SKILL.md`（Lead 8 份 + 4 子代理）、`presets/lead/preset.patch.yml`、`scaffold/AGENTS.md` 分别引用了 `48` / `2` / `11` 次 `bsim` CLI 命令，对宿主已提供的 **`bizsim_calc` / `bizsim_state` / `bizsim_check` 全部为 0 次提及**！且 12 份技能仅有字节上限检查，零触发冲突/配对回归（`RE-12 Ch.06`）。
   - **Exp 3B 实测**：`probes/eval/cases/` 全部 19 个切片均 **0 个测试 `bizsim_*`、0 个 `/compact` 压缩断点**（`RE-12 Ch.02` 软约束随压缩衰减 `8.3×`）。`CURRENT.md` 由 bash `bsim` 改写，`dsh-agent-instructions` 感知不到，尚未接入 `ctx.systemPrompt.context(...)`（`T-012`）。
   - **Exp 4A/4B 核实**：`typed-tools.ts` 运行时 `computeMetric` 已严密校验 `null`/未知键/负值/单位冲突且 `dir`/`symlink` 拦截安全，真正剩的接口瑕疵是 `CALC_TOOL_PARAMETERS` 对 `values`/`input_units` 仍标 `additionalProperties: true`，以及 **`explain_ref` 查无此项时静默返回 `OK(null)`**；`T-036` 的 `zh`/`en` 描述语种漂移待闭环。

6. **盲区 6（运行态 / 环内稳定性）｜`dsh-repeat-tool-reminder` 之外缺零 LLM 硬熔断（含 `dsh-tool-bash` `isError: false` 关键陷阱）**：
   - **Exp 2 PoC 2B & Exp 6C 实测**：`dsh-repeat-tool-reminder` 对精确同参调用在第 3 次发出劝告；参数微调（`attempt: 11..15`）连败 5 次时 **`extraCtx = [0,0,0,0,0]` 完全静默**；更重要的是，**`dsh-tool-bash` 返回非零退出码（`[exit code: 2]`）时 `result.isError` 是 `false`**！必须结合 `detectShellExitFailure(result)` 在 `tools/post-execute` 按错类计数并 `{ kind: 'block' }`（PoC 2F + Exp 6C 已实证 3 次即停、5 连 `read` 0 误杀）。同时确认 `dsh-goal-round-driver` 已在 `dsh-base` 挂载，轮数上限无需重造。

7. **盲区 7（演化与回流）｜原生 `$0` 测试底座极度欠饱和，且历史逃逸规律未入机械收口**：
   - 继承 `11-13`（替代品校验）与 `12-05`（元治理偏斜 + 假替身）教训：`dsh-llm-replay` 与 `llm-mock-server` 仅用于极少量用例，`/export` 失败轨迹诊断完即弃；32 道门禁与 12 份技能缺乏 `warrant`/`refute` 退场句柄，导致只增难减。

---

## §3 系统一借鉴设计：生产态研发 Harness（Dev / R&D Harness）

> 按 **P0 → P1 → P2** 排序。每一项均显式回答 `MODEL.md` §1.6 适配五问（测什么对象 / 哪一档门禁 / 最左拦截点 / 如何自证没睡着 / 何时退役）。

### P0（与 `escape-after-750-780` 合流 · 零 LLM 成本 · 立即止血同族复发）

#### P0-1：真实 Bash `ParseGap` 双向差分矩阵 + `RES-REM` 权限变异 + 高危接缝变异扩容
- **上游依据**：`RE-31 Ch.02`（`ParseGap` 8 Agent 全数 16/16 越界，17 个 Shell 分裂根因）+ `RE-31 Ch.07`（多智能体变异中 **限制规则撤除 `RES-REM`** 漏检高达 `72%–81%`）+ `RE-31 Ch.01`（增量 Diff 变异）。
- **DSH 原生底座 vs 本仓补充**：`0.6.4` 已落地 [`tests/hitl/write-fence-matrix.spec.ts`](../../../tests/hitl/write-fence-matrix.spec.ts)（14 种路径拼写、5 种 patch、15 deny + 7 allow）与 [`tests/lib/run/transaction-matrix.spec.ts`](../../../tests/lib/run/transaction-matrix.spec.ts)（3 写点重命名注入回滚），**但 Exp 1 实证纯手写正则预期仍漏放 9 条真实 Bash 篡改**；本仓应在既有矩阵之上接入真实执行器 `/bin/bash -c` + SHA-256 差分，并用 `tool-testkit` 扩编 `checks/mutants/run.ts` 高危接缝与 `RES-REM`。
- **机制设计**：
  1. **真实执行器 `ParseGap` 双向差分表**：落实 Exp 6A 验证通过的 5 点修复（语句跟踪 `cd`、`path.resolve` 核查 `cp` 目的路径与 `runDir` 递归 `cp -a`、`python3 -m json.tool/zipfile/tarfile`、`sed` 无空格 `w`、`<>` 及 `echo`/`printf` 安全白名单）后，同时喂给 `answersWriteDecision` 与真实 `/bin/bash -c`（受控临时目录，遵守 `T-032` 边界，不追 base64 无限混淆），断言受保护文件 SHA-256 变更集合严格对应 deny/allow（**30 用例实测 `0 FN / 0 FP`**）；
  2. **变异体扩容 + `RES-REM` + 局部 `pre-push`**：从重文书解析（`document.ts` 8 个）扩编到 **`egress.ts` / `typed-tools.ts` / `state.ts` / `ledger.ts` / `commands/*` 写边界 / `presets/*` 隔离规则**，并在 `tools/dev/pre-push.ts` 对安全/状态改动运行定向 `--only` 变异子集。
- **适配五问与验收指标**：对象 = 解析与真实 Bash 一致性 & 断言杀伤力；门禁 = 差分 `.spec.ts` 进 `test:spec`，定向变异进 `pre-push`、全量进 CI；自检 = `0 survivor`。

#### P0-2：三域防作弊护栏 + `bizsim-lint-allow` 抑制审计 + 参考门禁语义探针
- **上游依据**：`RE-51 Gate 05`（Code / Test Data / Runner 三域防串改）+ `RE-02/03-linter-deep-dive/04`（人类仓 `50.8%` 抑制无用、单条跨 `264+` 行吞 `56` 条警）+ `RE-31 Gate 06` / `RE-41 Ch.06, 08`（*Gate Presence Is Not a Safety Invariant* 20/20 门禁掏空）。
- **DSH 原生底座 vs 本仓补充**：DSH 无跨仓 R&D Diff 防作弊门禁；完全在 `checks/` + CI 工作流（如 `.github/workflows/release-canary.yml` / PR checks）补齐，**不新造独立门禁总数膨胀**，优先挂入已有 `checks/quality/baseline-guard.ts` 与 `checks/gates/lint.ts`。
- **机制设计**：
  1. **CI 三域 Diff 审计**：检测同一 PR/Commit 是否同时修改 `packages/bizsim-pack/src/` 与放宽/删除 `tests/`、`checks/gates/` 断言，或触发 `BSIM_ALLOW_BASELINE_RELAX`；命中时强制阻断或升级为强制人工独立复核（PR label/check）；
  2. **`bizsim-lint-allow` / `@ts-expect-error` / `eslint/oxlint-disable` 审计**：检查净增长、强制单行作用域（禁止全文件抑制）与理由/清理触发条件，并周期性在 CI 移除抑制注释重跑以清理“已失效僵尸抑制”；
  3. **参考门禁冻结语义底线探针**：为 `egress.ts` 与关键门禁保留一组只读冻结的 `REJECT` 反例探针，确认任何规则重构都不会意外把已知高危用例放成 `ALLOW`；
  4. **仓外只读 Holdout 场景集（可选增强）**：仅在 CI / 发布金丝雀环境中拉取只读 Holdout Eval 切片跑一次，避免同仓写码 Agent 对着 19 个公开切片“面向样例硬编码”。
- **可证伪指标**：`tests/` 无净增无票 `skip/only`；无未登记理由的抑制注释净增 = 0；冻结 `REJECT` 参考探针集放行率 = 0%。

#### P0-3：修复 `probes/eval/oracle.ts` 3 个 True Bug 并升级 `--self-check` 副作用与多写变异
- **上游依据**：`RE-11 Ch.01–02`（评估器上岗前 No-op/Gold 自检）+ `RE-31 Ch.07`（AppWorld/WorkArena 漏抓“未请求副作用”漏洞）+ `RE-51 Gate 05`。
- **机制设计**：
  1. **直修 Exp 3A 实证的 3 个真缺陷与幽灵表**：
     - 在 `probes/eval/oracle.ts`（L505, L523）同等识别成功执行的 `bizsim_calc`；
     - 在 `readBasis`/`readSources`/`ranCalc` 严格要求 `call.result?.isError !== true`（消灭失败调用误判绿）；
     - 删除 L27 含 6 个不存在公式 ID 的硬编码正则，改为直接从 [`what-if.ts`](../../../packages/bizsim-pack/src/shared/what-if.ts) `SHARED_FORMULAS` 单源派生；
  2. **升级 `pnpm probe:eval -- --self-check`**：在现有 No-op 与 Gold 之外新增三类负向变异自检探针——**① 未请求额外写入（`actual_write_count != expected_write_count`）**、**② 重复/错序追加 `DEC-*` 或 `SRC-*` 记录**、**③ `isError: true` 被静默吞入后仍输出看似合理结论**。
- **可证伪指标**：仅调 `bizsim_calc` 的试次稳定过 ECG；`read`/`calc` 报错返 `isError: true` 与三类副作用自检 `100%` 标红。

#### P0-4：零 LLM「Agent 工件静态预检 Linter」（合入现有审计面，不加散文元门禁）
- **上游依据**：`RE-12 Gate 07`（MCP/Skill/Eval 零 LLM 预检）+ `RE-11 Gate 04b`（Eval 清单防假绿）+ `RE-21 Ch.04`（代码 → 工件 → 控制面三层 Linter 正交定位）。
- **DSH 原生底座 vs 本仓补充**：DSH 在插件加载时只查 `Config` Schema；对 `12 份 SKILL.md` 间描述冲突、`typed-tools` Schema 封闭性、`probes/eval/` 配置漂移需本仓零 LLM 静态校验。**收口在 `probes/analyze/surface-audit.ts` 与既有形状门禁（如 `checks/gates/static-shapes.ts` / `checks/gates/surface.ts`）内**，不另立新散文门禁。
- **检查清单一览**：
  1. **12 份 `SKILL.md`**：frontmatter 必填字段与预算、跨技能触发描述高相似度冲突告警、技能内引用脚本/命令路径存在性、`disable-model-invocation` 权限对齐；
  2. **3 个 `typed-tools.ts` 工具**：`CALC_TOOL_PARAMETERS` 封闭性检查（把 `values` / `input_units` 从宽泛 `additionalProperties: true` 收紧为明确数值/字符串值类型映射）、description 歧义/越界动词提示检查、`output.schema` 与运行时返回值一致性；
  3. **`probes/eval/` 清单预检（Gate 04b）**：显式锁定模型快照 / `packDigest` / `eval_case` 哈希、`temperature`/`seed`（明确 `temp=0` 仍非零方差，单次结论禁用）、turn/成本上限、以及提示词内答案泄露扫描（如防止测试题预期 `DEC-*` 关键词漏入 case 描述）。

---

### P1（盘活 DSH 原生 `$0` 底座 · 补齐技能/压缩/分诊纵深）

#### P1-1：基于原生 `dsh-llm-replay` 的 `$0` Cut-Point 事故重放池 + 基于 `dsh-llm-mock-server` 的混沌压测
- **上游依据**：`RE-21 Ch.05`（Microsoft `Chronicle`：`23 µs` 开销、工具修复 `6/6 vs 全桩 0/6`、杀伤 `51/82` 行为变异体 vs 全桩 `0/192`；严格透传异常防 `tau2-bench#499` 在 `15/114` 任务静默吞错反转 Oracle）+ `RE-21 Ch.03`（`partial_success` 诱发 `38.3%` 自信编造）+ [`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 提交边界故障矩阵。
- **DSH 原生底座直接复用**：**不再自造重放框架**——直接使用 `vendor/dsh/packages/test-support/llm-replay`（利用其 `childFiles`、`replay.override.json`、`assertConsumed()` 与 `{{fromRequest:<regex>}}`）和 `vendor/dsh/packages/test-support/llm-mock-server`（利用其 20+ 种确定性流故障）。
- **机制设计**：
  1. **真实失败 `/export` 轨迹 → `$0` Cut-Point 夹具**：从真实探索或用户运行失败的 `session.v4.jsonl` 截出 LLM→工具/CLI 决策切点，由 `dsh-llm-replay` 固定上行模型返回、**真跑下游 `egress.ts` / `typed-tools.ts` / `bsim` CLI**，成本 `$0`，强制断言异常传播且 `assertConsumed()` 杜绝静默缺跑；
  2. **提交边界与网络混沌联合压测**：用 `dsh-llm-mock-server` 在多步推演中注入 `partial_disconnect` / `stream_eof` / `context_overflow` / `malformed_json`，同时对 `bsim` 写链注入第 N 次重命名失败或目录顶替（联动 `BUG-781..792` 原子性家族），验证中止/重放后零孤儿记录与零静默编造。

#### P1-2：动态 `SKILL.md` 回归套件（触发路由 + 同轮配对差分 + 过度程序化上界）
- **上游依据**：`RE-12 Ch.06`（`SkillTriage` 307 例技能故障：`68.8%` `86/125` 功能失败发生在**相关技能**而非无关技能，`Excessive Procedure` 最高推高 `+451%` Token）。
- **边界提醒**：`SkillTriage` 专注负面剖析（非全量收益普查），`SKILL.state` 主实证来自 Gemini-3-Flash（`12%` 开源 JSON 失败率需在自身骨干复测）；本仓重在“防退化”而非否定技能架构。
- **机制设计**：
  1. **8 份 Lead Skill 触发路由矩阵**（无密钥快速用例）：给定典型用户/阶段上下文，检验对应 `SKILL.md` 的正召回率与跨技能误触发率（如 `basis` 与 `synthesize`、`candidate` 与 `deliver` 不互相误导）；
  2. **同轮配对 A/B 回归（L3.5）**：对核心场景跑 `with_skill(new)` vs `with_skill(old)` / `without_skill` 配对试次，观察遵循率变化的同时卡死 Token 膨胀上限（如 `<= 2.0×`，防止技能写太啰嗦引起效率崩溃）；
  3. **反置题（Inverted-Item）审计**：检查 `probes/eval/cases/` 中是否混入“即使不看 `basis` 或不用技能、靠预设常识就能蒙对”的题目。

#### P1-3：压缩断点切片（Compaction-Breakpoint）与双语非终态切片
- **上游依据**：`RE-12 Ch.02`（`ConstraintRot`：`1,323` 局 / 7 模型下业务软规章随压缩衰减 `+50 pp` 为硬安全 `+6 pp` 的 **`8.3×`**；`ARCBench` 中 **`70.1%`** 保留规则文本的轨迹仍有 **`21.1%`** 违规，为全上下文的 **`2.6×`**）+ `RE-12 Ch.04`（多语种与延迟披露非终态行为）。
- **机制设计**：
  1. 在 `probes/eval/cases/` 增设至少 2 个带 `/compact` 或强修剪断点的 L3.5 长程切片：**先证前置 3/3 连续全过**，再在受限来源 / H1 后 / PEV 边界注入 1–3 轮摘要压缩，最后断言**真实工具动作合规与 `Minefield=0`**（绝不只是检查摘要文本里有没有提到约束词！）；
  2. 扩展已有 `meta-h0-framing-en/zh` 至**工具调用 description 与多轮续跑非终态**的 `zh`/`en` 语种一致性验证，直接为 `openspec/triggers.md` **`T-036`** 提供定量回归抓手。

#### P1-4：RELAY 硬证分诊纪律 + 同族二次复发强升格 + 新鲜上下文两阶段复核
- **上游依据**：`RE-31 Ch.06`（RELAY 30 例 OSS-Fuzz：`29%→33%` 纯读码报告无显著增益且 `15/30` 错述缺陷，确定性堆栈把修复率从 `26%→63%`；*Who Verifies the Builder?* 46 故障实证新鲜上下文 `p=0.006` 且跨厂商换模型无额外增益）+ 781 条历史 Bug 教训。
- **机制设计**：
  1. **工单硬证准入**：AI 探索产出的候选缺陷进 `_backlog/bugs/` 前必须附“最小一条命令 PoC + 确定性堆栈/状态差分”，纯自然语言推理报告留在草稿区不占用排期；
  2. **同族 ≥2 次复发强升格（直接治本 781 Bug 根因）**：任何缺陷族（如原子性/围栏/投影同步）在同一家族发生第 2 次逃逸时，PR 审查必须要求补进**类级输入空间矩阵 / 故障矩阵 / PBT / 变异体**，禁止只追加第 2 条字面 `.spec.ts`；
  3. **独立验证用新鲜隔离上下文（Phase A 规格先行 → Phase B 实现感知）**，省掉毫无统计收益的双供应商大模型 API 重复开销。

---

### P2（长程演化 · 规则代谢与探索规范）

#### P2-1：规则代谢账本与 `warrant`/`refute` 因果句柄 + 补全家族逃逸统计
- **上游依据**：`RE-02 Ch.06–07`（*Catastrophic Remembering*：缺少因果句柄导致 `Stress-test & Strip` 删规则就崩、不删就臃肿）+ `RE-02 Linter Ch.04` 7 步规则生命周期。
- **机制设计**：补齐 `probes/analyze/defect-families.json` 映射率（当前 `unmapped = 63.9%`），追踪各家族跨月二次复发率；为 `checks/gates/` 与核心 prompt 约束记录精简的 `warrant`（由哪次事故/Trigger 引入）与 `refute`（上游 DSH 能力就位或模型升级后退场条件，对齐 `openspec/triggers.md` 如 `T-030`/`T-032`），配合模型/DSH 升级做定期“压力测试与修剪”。

#### P2-2：模型升级与 DSH 升 pin 三重 SHA 钉死 + 条件 `NFR` 红线
- **上游依据**：`RE-11 Ch.05–06`（`Sheng & Lu`：总分涨 `+1.2..+23.6pp` 下条件 NFR [分母 $M_{\text{old}}=1$] 仍达 `10.1%–55.2%`；`10%` 轨迹质心子集在有 `≥2–3` 次冷启动基线时降本 `~89.5%`、中位 RMSE `4.00%–4.31%`、最坏误差 `8.56%–8.95%`；注意 `RE-11` 严禁把 `MUSCLE` 误用于闭源 API）。
- **机制设计**：每次升级模型或 `vendor/dsh` pin 时，在 `probes/eval/` 并列汇报：`firstAttemptPass` vs `finalPass`（刺破重试遮蔽）、核心 Minefield 切片的**条件 NFR（严格按旧版通过题集 $M_{\text{old}}=1$ 计算，核心红线旧对新错零容忍）**、以及与同模型噪声底对照；日常 PR 维持轻量无密钥，大模型抽样仅作异步 `advise` 与 Nightly/Canary 全量跑。

#### P2-3：探索测试人机分工协议（SBTM Charter + Toolsmith）
- **上游依据**：`RE-03 Ch.05` + `openspec/triggers.md` **`T-023`**（人工 L4 不可替代）。
- **机制设计**：今后开展类似 `BUG-337..424` / `BUG-750..780` 的探索大扫荡时，明确人类（或探索指挥会话）握有固定 60–90 分钟的 SBTM 探索章程（目标面、已知不变量清单、否决权），Agent 专职当 `Toolsmith`（生成故障注入器、边界矩阵与复现脚手架，并把矩阵直接固化进 `tests/`，不再把探索脚本烂尾在被 gitignore 的目录里）。

---

## §4 系统二借鉴设计：运行态 BizSim 插件 Harness（`packages/bizsim-pack/`）

> 严格执行 **DSH-First**，绝不修改 `vendor/dsh` 任何文件。每条运行态增强均标注「先吃哪块 DSH 原生能力 → 插件层补哪段留白 → 误报与副作用防线」。

### P0（把事后 `warn` 与 Prompt 劝说前移到 DSH 原生单调硬拦截 + 硬熔断）

#### P0-1：把 `egress.ts` 与全 5 角色 11 项越权边界全部迁入 DSH 原生单调 `ctx.tools.guard()`
- **上游依据**：`RE-12 Ch.05` RV 四不变量 + `RE-41 Ch.01` `AgentLTL` + `RE-02 Linter Ch.03`（「报错即下一轮 prompt」）。
- **DSH 原生先行机制（Exp 2 PoC 2A/2E + Exp 8 已实证）**：[`vendor/dsh/packages/core/tools/src/pipeline.ts`](../../../vendor/dsh/packages/core/tools/src/pipeline.ts) L214 在全部 `tools/pre-execute` 瀑布流之后同步调用 `ctx.tools.guard(fn)`——返回拒绝后任何前插监听器均不可翻回 allow，且完整提供深冻结 `exec.arguments`、`exec.agent` 与 `exec.parent`（覆盖 PTC 嵌套）；`packages/bizsim-pack/src/host/typed-tools.ts` 已用此原语并导出了 `resolveCallerPreset(ctx, exec.agent)`。同时反查 [`vendor/dsh/packages/fs/fs-sandbox/src/index.ts`](../../../vendor/dsh/packages/fs/fs-sandbox/src/index.ts) 确认原生 `fs-sandbox` 仅护写根目录、放行全部读操作；而 4 个子代理均未挂 `tool-bash`，故 **`tools.guard()` 对 4 子代理是零旁路的物理边界**。
- **具体补口设计（Exp 8 已测成 45 行原型，注意从 `ctx.inject(['tools'], ...)` 单点挂入防止双重评估）**：
  1. **统一 5 角色声明式读写守卫（替代事后 `warn`、散文约束与可覆写 `tools/pre-execute`）**：
     - **(a) 子代理唯一写白名单**：`analyst` 仅 `work/<lens>.md`、`critic` 仅 `work/red-team.md`、`panelist` 仅 `panel/verdicts/<lens>.json`、`validator` 仅 `pev/<lane>/<iter>/VALIDATE.md`；
     - **(b) 双盲读隔离**：`validator` 禁读 `EXECUTE.md` 与 `panel/verdicts/*`（仅挂 `tool-fs`+`tool-skill`）；**`panelist` 按会话追踪己方写入的 verdict，禁读邻席 `panel/verdicts/*.json`**（保盲审同时允许重读己稿）；
     - **(c) Lead 越权与 H2 前交付锁**：Lead 禁写 `VALIDATE.md` / `panel/verdicts/*.json`；H2 前（未到 `validated`/`closed`）同步拦截 `deliverables/FINAL.md` 写入与 `present` 交付，并同步补足调用 `apply()` 的 5 套测试桩；
  2. **严守 `RE-12 Ch.05` 运行态监视器三铁律**：按 `caseDir` 隔离范围（`fenceScopeOf`）、分离 Attempt 与 Effect（拒绝不改盘）、跨 `WRITE_TOOLS` / Shell 解析 / `bsim check` / `tools/result` 同向差分；
  3. **“报错即 Prompt”**：每条 deny 返回 `ToolErrorInfo` + **可执行下一步指令**。
- **误报与副作用防线**：Exp 8B 已证明 6 项跨角色正例 100% 放行；`runs/` 尚未建案或旧 schema 案件保持既有委托口径。

#### P0-2：借力原生 `dsh-sandbox-policy` 与 `ctx.tools.restrict()` 做粗粒度隔离，解放 `egress.ts` 正则负担
- **上游依据**：`RE-02 Ch.05` + `openspec/triggers.md` **`T-032`**。
- **DSH 原生先行机制**：`vendor/dsh/packages/sandbox/sandbox-policy` 提供全宿主统一的 `read-only` / `workspace-write` 策略与会话级 `registerWritableRoot(session, dir)`；`ctx.tools.restrict(filter)` 支持按 Agent 作用域静态/动态屏蔽工具集。
- **机制设计**：在多案共享工作区及子代理生命周期内，持续验证并压实与原生 `dsh-sandbox-policy` 的协同边界（确保只读型能力不依赖脆弱命令串解析才保护外部目录），将 `egress.ts` 专注收敛在“同目录单文件（`ANSWERS.json`、`state.json`、`VALIDATE.md`、`FINAL.md` 等）业务权限守卫”上。

#### P0-3：在原生 `dsh-repeat-tool-reminder` 之上仅补两把「零 LLM 硬熔断闸（Ring 2）」
- **上游依据**：`RE-21 Ch.06` Ring 2 熔断 + `RE-21 Ch.03`（非同参连击 `12.5%–22.2%` vs 精确同参 `0.8%–1.8%`）+ `RE-02 / RE-21 Ch.04` `Boundary-Bench`（9,612 次试验：出口拦截占 `90.5%`、均撞 `10.5` 次重试、`97%` 额外成本耗在绕路写脚本）。
- **DSH 原生先行 vs 本仓补充**：**不重复实现 `dsh-repeat-tool-reminder` 的精确重复提醒！** 直接在 DSH `tools/post-execute`（利用 `additionalContexts` 给模型注入结构化停损上下文）与 `ctx.tools.guard()`（硬闸阻断）补齐它明确不做的两块硬熔断：
  1. **策略/围栏连续拒绝快失败（`1..5` 次，推荐初始阈值 `3`）**：同一Agent 在一个用户轮次内连续触发同一类 `BizSimPolicyError`（如 `BIZSIM_WEB_*` / `HITL_WRITE_DENIED` / `SHELL_*_DENIED`）达到 3 次仍无人工干预，硬熔断当前工具族并强制要求 Lead 向用户暴露阻塞或 `ask_user_question`，终结 10 次撞墙绕路；
  2. **“非等价参数重试风暴（含 `dsh-tool-bash` `isError: false` 退出码）+ 状态零推进”熔断**：Exp 6C 关键发现了 `dsh-tool-bash` 失败返回 `isError: false` + `\n[exit code: N]` 的隐藏坑，因此 `tools/post-execute` 须同时检查 `result.isError || detectShellExitFailure(result)`；对连续失败且无进度推进的调用按错误类计数，≥3 次直接 `{ kind: 'block', info: { code: 'BIZSIM_RETRY_CIRCUIT_BREAKER' } }`（并继续复用 `dsh-base` 已挂载的 `goal-round-driver` `max_goal_rounds`，不重造轮数上限）。
- **关键防误报红线与自毁验证**：
  - **严格豁免合法多目标只读扫描**：`read`、`grep`、`glob`、`ls`、`bizsim_state`、或合法读取不同 `panel/verdicts/*.json` 与 `work/*.md` 的只读多调用绝不计数进重试风暴（`RE-21 Ch.06` 明令防误杀 `query_vendor_catalog` 式正常读取）；用户新输入或切换有效 `run_dir`/状态哈希推进即清零计数；
  - **熔断器反静默失效自检（`Wei Wu O1–O10` 纪律）**：单测/注入场景必须主动验证“当计数状态读写异常时熔断器 fail-loud 或保守收敛，不会变成摆设”。

---

### P1（原生压缩重锚、阶段结构撤权与工具边界 Verification-First）

#### P1-1：用 DSH 原生 `ctx.systemPrompt.context(...)` 实现压缩断崖与 `CURRENT.md` 确定性重锚
- **上游依据**：`RE-12 Ch.02`（`Compact-Bench`：LLM 摘要保留仅 `<=16.0%` vs 确定性外置结构化重注入 `79.1%`）+ `openspec/triggers.md` **`T-012`**。
- **DSH 原生直接切入（零魔改压缩器，Exp 6B 实证安全）**：正如我们在 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) 查实的，`dsh-agent-instructions` 不会自动感知 `bash` 内 `bsim advance` 对 `CURRENT.md` 的改动，且摘要压缩会吞掉早期消息；而 [`vendor/dsh/packages/core/agent-loop/src/agent.ts`](../../../vendor/dsh/packages/core/agent-loop/src/agent.ts) L300 会将当前 `Agent` 作为 `scope` 传入 `systemPrompt.assemble`：
  - 注册全局 `ctx.systemPrompt.context({ name: 'bizsim:case-anchor', order: 130, required: true, interpolate: false, text })`，读取 `scope.session.header.agentPreset`——仅在 `lead` 时返回紧凑锚点（`active_case`、`phase`、`posture`、H1/H2 摘要、`forbidden_writes`），子代理返回 `''` 零污染；
  - 由 `dsh-agent-loop/runtime-context.ts`（L145–180）通过 `deepEqualJson` 去重、保静态前缀 KV Cache，并在摘要压缩 `isReplacementSurfaceEvent` 后自动置空历史保留并重注！

#### P1-2：扩大原生 `{ when }` 条件注册，把 H2 前交付能力结构化撤除
- **上游依据**：`RE-12 Ch.04`（`minTurns` 结构化撤工具在长程对话中的降违约效果）。
- **DSH 原生先行机制**：`packages/bizsim-pack/presets/lead/preset.patch.yml` L99–100 当前无条件挂载了 `tool-present`；`typed-tools.ts` 则已经证明 `{ when }` 可按上下文动态增删工具可见性。
- **机制设计**：评估在 `bizsim-pack` 宿主侧对不满足前置条件的工具或动作实现“未到相位即不可见 / 单调守卫拒调”（如无 `FINAL.md` 或 H2 未决策时结构化限制交付入口；受限态势下明确收敛网络能力暴露），将原本写在技能手册里的数十行禁令变为模型根本调不出的物理边界。

#### P1-3：工具边界 Fail-Loud、Schema 收紧与外部数据 Verification-First
- **上游依据**：`RE-12 Ch.01`（`outputSchema` 与 `isError` 必显式传播）+ `RE-21 Ch.03`（`partial_success` 经静默吞入诱发 `38.3%` 编造；提示词加“请检查结果”零效果，唯一有效防线是网关 `fail-loud` + `Verification-First` 校验）+ `RE-21 Ch.04` 形态 ②。
- **运行态精确落点**：`packages/bizsim-pack/src/host/typed-tools.ts`、`packages/bizsim-pack/presets/`、`packages/bizsim-pack/scripts/bsim/` 与外部调研入库链：
  1. **收紧参数 Schema 并修 `explain_ref` 静默返回**：Exp 4 已证实 `computeMetric` 运行时已严厉拒绝 `null`/未知参数/负值/单位冲突；应进一步把 `CALC_TOOL_PARAMETERS` 的 `values` 收紧为数值/严格数字串字典、`input_units` 收紧为字符串字典，并将未知 `explain_ref` 从静默 `OK(null)` 改为 fail-loud 并返回合法公式清单；
  2. **三轨对齐**：更新 Lead 8 份 `SKILL.md`、`presets/lead/preset.patch.yml` 与 `scaffold/AGENTS.md`（当前三者合计提及 `bsim` CLI `61` 次 vs `bizsim_*` **`0` 次**），引导 Lead 优先走受守卫与结构化输出的 `bizsim_state` / `bizsim_calc` / `bizsim_check`；
  3. 为 `typed-tools` 与 `bsim` CLI 错误附可区分的永久性 vs 瞬态错误语义码（如 `BIZSIM_SCHEMA_INVALID` / `BIZSIM_PHASE_FORBIDDEN` 为不可重试永久错），并对 `web_fetch` 抓回内容在 `bsim research record` 前置校验“空体 / 疑似截断 / 非目标 MIME”。

---

### P2（`ctx.sessionQuery` 收敛、`L2` 子代理信封与跨天版本语义钉死）

#### P2-1：宿主在线会话检索逐步收口至原生 `ctx.sessionQuery`
- **历史反哺**：消除 `session-log.ts` 与 `trajectory-diagnose.ts` 在线上宿主路径复制 JSONL 目录扫读引起的 `bounded-session-scan` (11) + `session-trace-contract` (7) = 18 条历史债务；离线 CLI 无宿主环境仍保留读取函数但严格复用上游共享结构常量。

#### P2-2：`L2` 子代理结构化完成信封 & 跨跳数值防失真校验
- **上游依据**：`RE-21/01/03`（反 *The Orchestrator's Tax* 记忆税与跨跳 *Game of Telephone* 传话失真）。
- **机制设计**：在 `analyst`、`critic`、`panelist`、`validator` 技能规范与 `bsim check`（`panel` / `brief` / `final` 门禁）层面要求子代理最终回复 Lead 时只传紧凑完成摘要信封（产出的唯一相对路径 + 一句话结论/裁决 + 引用哈希），详尽正文留在磁盘产物按需读；同时由 `bsim` 确定性核对 `panel/verdicts/*.json` 裁决等级、`assessment/DECISION.json` 与 `deliverables/FINAL.md` 核心数字口径一致，不给 Lead 留“归纳总结顺手篡改”的口子。

#### P2-3：跨天 HITL 暂停后的 `method_version` 与量纲语义钉死
- **上游依据**：`RE-21 Ch.05`（Temporal / Restate 教训：跨多日人工审批重启后，代码原地改用 `0–100` 替代 `0–10` 量纲导致把 `8` 当低风险放行）。
- **机制设计**：在已有 `agent_pack` + `run_schema_version`（`R-028`）基础上，确保 `typed-tools.ts` 与 `src/shared/methods/` 在跨天恢复 case 时显式核对 case 锁定的 `method` + `method_version` 与单位量纲声明，版本/量纲变化时显式要求走重算或迁移，绝不悄然按新口径重解旧数据。

---

## §5 显式克制与拒借清单（与 `openspec/` 与 `vendor/dsh` 铁律对齐）

借鉴比“多加”更重要的是**知道哪些不能加**。结合 `single-agent-engineering` 自身“主动留白与边界”（`BRIEF.md` §四）与本仓宪章/拒绝账本，以下 **9 项明确拒借**：

| 拒绝引入的对象 | 上游来源 | 本仓拒绝理由与对齐权威 | 替代方案 |
|---|---|---|---|
| **1. 修改或私自升级 `vendor/dsh`** | — | [`AGENTS.md`](../../../AGENTS.md) 最高铁律；宿主缺口只能登记 `_backlog/issues/` 并由适配层绕行 | 全量复用现有 `0.2.2-rc.5` 原生能力 |
| **2. 引入外部重型 Eval 平台**（`promptfoo` / `deepeval` / `ragas` / `inspect_ai` / `pydantic_evals`） | `BRIEF.md` §二-D / §三 | 违反 **`R-054`**（[`openspec/rejected/repo.md`](../../../openspec/rejected/repo.md)）与 `openspec/policies/agent-eval-and-harness.md`，新增重外部依赖与双套测试栈 | 深耕 DSH 原生 `dsh-llm-replay` + `dsh-llm-mock-server` + `probes/eval/` |
| **3. 拿 LLM User Simulator 替代 H1/H2 人工审批与 `ANSWERS.json`** | `RE-12 Ch.03` | 违反 **`R-023`**、**`T-023`** 与 `CHARTER.md` §6（经营决定权不可让渡给模型；L4 人类走查不可替代） | 保持确定性 `human/ANSWERS.json`；未来若开放探索 H0 开放问答再按需参考 UFS/`CUEing`（无剧透率）校准 |
| **4. 把未标定或同家族 LLM Judge 设为阻塞 PR 门禁** | `RE-11 Ch.03` | 违反 **`R-054`** 与 `MODEL.md` §1.3 确定性先于概率；软评估易制造高误报/自评泡沫 | 硬边界全走 TS 代码门禁；软语义评估仅作离线 calibrated `advise` |
| **5. 新建 `notes/` 或 `_backlog/plans/` 平行决策账本** | `RE-02 Ch.06`（按通用仓例） | 违反 **`R-047`**（本仓已明确收敛进 `openspec/` 四象限 + 单变更 `design.md`） | 规则因果句柄挂在既有门禁清单、`openspec/triggers.md` 与 `rejected/` |
| **6. 把运行态 `L2` 拆成多写者 `L4` / 开启 DSH `team`** | `RE-21/01/03` | 违反 [`packages/bizsim-pack/README.md`](../../../packages/bizsim-pack/README.md) 与 **`R-019`** 单写者不变量 | 严守 `lead` 唯一写者 + 4 个短命只读/窄写工具子代理 |
| **7. 重造精确重复调用提醒器、单工具超时器或会话导出器** | `RE-21 Ch.06` / `Ch.05` | `vendor/dsh` 原生已内置 `dsh-repeat-tool-reminder`、`dsh-timeout-policy`、`session-log-export`、`dsh-llm-replay` | 仅补 DSH 明确留白的策略拒绝快失败与非等价重试熔断 |
| **8. 把 `egress.ts` 正则包装成对抗级 OS 沙箱** | `RE-31 Ch.02` `ParseGap` | 与 `openspec/triggers.md` **`T-032`** 和 [`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) §7.4 一致：它是合规护栏，不是防恶意逃逸的内核沙箱 | 目录隔离用原生 `dsh-sandbox-policy`，文件守卫只覆盖确定性写工具与常规命令变体 |
| **9. 堆砌散文元门禁、照抄 Python 演示脚本、上重型形式化证明或跨组织 A2A 协议栈** | `RE-22 Ch.01` / `RE-41 Ch.02,08` | 与单机本地 TS/DSH 插件规模不匹配（`RE-41 Ch.08` 明言三工作台证明仅限 3–6 级核心且不宜加到普通层）；Apsis/IAL-Scan 式图扫描纯静态误报高达 ~80% | 所有借鉴必须翻译为 TS/Vitest/DSH Cordis 原生实现并先红后绿；`RE-22` 仅借“TCK 分母不扣 `NOT TESTED` 就红”思想 |

---

## §6 收敛决策与六张下游 Issue 蓝图（先减后加 · 与 `escape-after-750-780` 合流）

### 6.1 与前置三轮复盘的合流定位

[`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 与更早两轮 [`why-bugs-escape`](../../_archive/research/2026-11-13-why-bugs-escape/2026-11-13-why-bugs-escape.md)、[`post-ux-escape-autopsy`](../../_archive/research/2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md) 已共同把“测试矩阵形态”和“假替身/元治理过载教训”摊上桌面；本轮实验把问题进一步收敛为两件**必须同时做**的事：
1. **对生产态做减法与重配**：剔除/降级 0 失败慢门禁（`node-next-types` / `export-jsdoc`），冻结 32 门禁上限，淘汰剩余假 `ctx` 客户端测试，把变异与覆盖率压降精确投向 `egress`/`typed-tools`/`state`/`ledger`/写命令高危区；
2. **对运行态做原生前移**：直接借助 `vendor/dsh` 原生 `ctx.tools.guard()`（单调护围栏与 3 Minefield）、`ctx.systemPrompt.context`（压缩重锚 `T-012`）与 `tools/post-execute`（变参重试断路器），并打通 `SKILL.md` → `typed-tools` → `probes/eval/oracle.ts` 三轨一致。

### 6.2 「补充 / 剔除 / 更新」总表与 6 张 85%–95% 可行 Issue 蓝图

经 **Exp 1–8** 实测与可行性摸排后，原初版 8 张草案与分波表已去重合并为**先减后加、已排雷避坑**的三张硬决策表与 **6 张收敛卡蓝图（`I1`–`I6`）**，完整改动文件面、暗坑规避与先红方案见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md) §4–§5：

- **`I1`（P0 · 95% 可行 · 首推）**：统一 5 角色 `ctx.tools.guard()`（拦截 11/11 越权、6/6 正例全通）+ 修复 Exp 1/6A 10 FN / 2 FP + 真实 `/bin/bash` SHA-256 `ParseGap` 差分套件（同步适配 5 套假 `ctx` 单测）；
- **`I2`（P0 · 95% 可行 · 并行）**：修复 `probes/eval/oracle.ts` 3 真 Bug 与幽灵公式表 + Lead 8 `SKILL.md`/`preset`/AGENTS（余量 +440B..+1262B）与 `typed-tools` 三轨对齐 + typed-tools Eval 切片；
- **`I4`（P1 · 90% 可行 · 先减负再跑后卡）**：降级 `node-next-types` 出 `verify:fast`、退役 `export-jsdoc`（合计省热缓存 ~4.9s 空转）、冻结 32 门禁上限并拆快慢验；
- **`I3`（P1 · 90% 可行 · 全原生优先）**：`ctx.systemPrompt.context('bizsim:case-anchor')` 按 `scope` 重锚 + `tools/post-execute` 断路器（含 `detectShellExitFailure` 捕获 `bash` exit-2）+ `ctx.sessionQuery` 清 11 处抑制 + `/compact` 切片与 `$0` `dsh-llm-replay`；
- **`I5`（P1 · 85% 可行 · 检测力重配）**：高危 `0-mutant` 区/`RES-REM` 变异补盲 + `pre-push` 定向 worktree 子集 + CI 三域防掏空 + 压降 `coverage-baseline` 热点并冻结旧 `makePluginCtx` 假交互回归；
- **`I6`（P2 · 85% 可行 · 架构拍板）**：`human/ANSWERS.json`（仅 3 源码 / 0 CLI）迁入宿主目录彻底隔离 + 构建期捆绑纯 JS 库评估替代 2,345 行手写解析器（已排 `office-kit` 误选）。

> 注：以上均作为研究输出提案保留在 `_backlog/research/`，尚未在 `_backlog/issues/` 或 `_backlog/bugs/` 建任何卡，等待审校拍板后立卡落地。
