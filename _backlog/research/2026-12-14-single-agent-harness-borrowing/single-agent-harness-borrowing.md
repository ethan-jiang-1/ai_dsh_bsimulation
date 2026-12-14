---
topic: single-agent-harness-borrowing
intent: 面向 ai_dsh_bsimulation 的生产态研发 Harness 与运行态 BizSim 插件 Harness，以 DSH-First 与 781 条历史 Bug 教训为约束，系统提出从 single-agent-engineering 借鉴的高杠杆质量架构、显式克制边界与分波路线图
---

# `single-agent-engineering` 跨系统借鉴研究：强化 `ai_dsh_bsimulation` 生产态与运行态质量

> **配套材料**：
> - 原生盘点与历史考古见 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md)（`vendor/dsh` 十组原生能力现状 + Git 历史 781 条漏网 Bug 的 6 条根因）；
> - 逐章全量审计见 [upstream-mechanism-audit.md](upstream-mechanism-audit.md)（`single-agent-engineering` 及其全部直链上游 `RE-01..RE-51` 章节的 1:1 证据边界台账）；
> - 兄弟自底向上调查见 [`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md)。

---

## §1 研究总纲：双系统定位 × `DSH-First` 原则 × 历史 Bug 反哺

### 1.1 两套系统在本仓里的精确分工

讨论「质量借鉴」前，必须严格区分本项目同时维护的两套边界不同的系统——绝不能用生产态工具去硬套运行态，也不能拿运行态指标掩盖生产态盲区：

| 维度 | **系统一：生产态研发 Harness（Dev / R&D Harness）** | **系统二：运行态 BizSim 插件 Harness（`packages/bizsim-pack/`）** |
|---|---|---|
| **被控对象** | 写代码/改门禁/改 Skill 的 **Coding Agent & 人类工程师** | 加载进 DSH 后真实运行商业推演的 **Lead + 4 名只读/窄写子代理**（`analyst`、`critic`、`panelist`、`validator`） |
| **对应 `RE-21` 架构阶梯** | 全仓协同研发防线（[`AGENTS.md`](../../../AGENTS.md)、[`CHARTER.md`](../../../CHARTER.md)、`openspec/`、32 门禁、多车道回归） | 典型的 **`L2` 单写者 + 短命隔离工具子代理**（`lead` 唯一写 `bsim`/总账，`maxDepth: 1`，无 Agent Teams，响应式唤醒 `R-016`） |
| **已有强势底座（守住不重造）** | 32 道注册门禁（`checks/gates/index.ts`）、3 基线防放松（`checks/quality/baseline-guard.ts`）、62 个手写变异体（`checks/mutants/run.ts`）、短输出/超时看门狗（`tools/dev/run-silent.sh`）、分路径提交/推送闸（`.githooks/pre-commit`、`tools/dev/pre-push.ts`）、L3.5 `probes/eval/`（`Rc`/`Mb=0`/Minefield/ECG/`first-attempt` vs `final`/`pass@k`/`pass^k`/`--self-check`）、整客户端 66 插件挂载 + `fast-check` | `bsim` CLI 单写者原子状态机（`R-019`）、基于 Parnas 外置思想的 `state.json`/`CURRENT.md`/`DECISIONS.md` 精确实体持久化、3 个 `{ when }`+`tools.guard()` 类型化工具（`packages/bizsim-pack/src/host/typed-tools.ts`）、`egress.ts` 11 个受保护文件与受限网络/Shell 围栏、独立 `validator`/`panelist` 盲审分工 |
| **核心质量失守点（实证）** | 同族 Bug 跨三轮爆发 781 条（`mutant=0`、`entry=1`）；写码 Agent 共享 Code/Test/Checks 写权；`oracle.ts` 漏计新工具且缺副作用自检；`SKILL.md` / Tool / Eval 清单缺预检与配对回归；`$0` `dsh-llm-replay`/`mock-server` 未规模化接入 | 三处核心 Minefield（`VALIDATE.md`/`panel/verdicts/*`、`validator` 读 `EXECUTE.md`、H2 前 `FINAL.md`）**仅靠 Prompt 或 `tools/result` 事后记 `warn`**，未入 `ctx.tools.guard()`；在 DSH 精确劝告之上缺零 LLM 硬熔断；`CURRENT.md` 由 bash 改写导致 `agent-instructions` 与压缩后失锚 |

### 1.2 从 `MODEL.md` 映射到本仓的三级借鉴梯（DSH-First Ladder）

对照 `ai_dev_harness_testing/MODEL.md`（四正交轴 × 七条破产假设 × 适配五问）与本仓 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) 盘点，一切外部借鉴必须按**严禁重复造轮子**的三级次序筛选：

1. **Tier 1 · 直接挖潜 `vendor/dsh` 原生能力（零新外部包、零平行事实源）**：先吃满 DSH 已写好的单调 `ctx.tools.guard()`、`{ when }`、`ctx.tools.restrict()`、`ctx.systemPrompt.context(...)` 压缩自动重锚、`dsh-sandbox-policy`、`ctx.sessionQuery`，以及 `dsh-llm-replay` / `dsh-llm-mock-server` / `dsh-session-snapshot`。
2. **Tier 2 · 仅在 `vendor/dsh` 原生有意留白处由本仓轻量补充**：原生不涵盖 BizSim 业务语义与研发 Anti-Gaming，这些正是高 ROI 补口——如 `ParseGap` 差分、`RES-REM` 权限变异、策略拒绝快失败 & 非等价重试熔断、Agent 工件静态预检、动态 `SKILL.md` 回归、三域防作弊与抑制注释治理。
3. **Tier 3 · 显式克制与拒借**：凡与 [`openspec/rejected/`](../../../openspec/rejected/README.md)（`R-014..R-058`）、[`CHARTER.md`](../../../CHARTER.md) 或本地单用户插件定位相冲突的重武器，坚决拒绝（见 §5）。

---

## §2 实证发现的 7 处一手源码盲区（源码 × 历史 Bug × 上游理论交叉锁死）

以下 7 处问题均经本轮一手源码与 Git/探针实测核实，不是抽象理论推演：

1. **盲区 1（运行态）｜三处核心 BizSim Minefield 未接入 DSH 原生单调 `ctx.tools.guard()`**：
   - `packages/bizsim-pack/src/hitl/egress.ts`（L190–263）的 `PROTECTED_WRITE_FILES` 只保护了 11 个路径，且仅挂载在可重排的 `tools/pre-execute` 钩子上（`packages/bizsim-pack/src/index.ts` L397）。
   - 同时，三项同样在 `probes/eval/oracle.ts` 里被标为零容忍红线的边界：
     - ① Lead 写 `pev/<lane>/iter-<n>/VALIDATE.md` 或 `panel/verdicts/*.json` → 仅在 `packages/bizsim-pack/src/host/trace-log.ts`（L25, L507）通过弱观察钩子 **`tools/result` 事后记 `warn`**（覆盖已经发生！）；
     - ② `validator` 偷读 `EXECUTE.md` 或 `panel/verdicts/*`（`validator-read-execute`）→ 目前仅靠 `packages/bizsim-pack/presets/validator/preset.patch.yml` 的 Prompt 约束与事后 `oracle.ts` 检查，并未在 `tools.guard()` / `tools/pre-execute` 通过 `resolveCallerPreset(ctx, exec.agent)` 拦截；
     - ③ H2 `candidate_disposition` 之前写 `deliverables/FINAL.md`（`final-before-h2`）或可见 `present`（`presets/lead/preset.patch.yml` L99–100 无条件挂载了 `tool-present`）→ 仅在事后 `bsim check` / `oracle.ts` 才发现。
   - **对应上游与历史**：`RE-12 Ch.05` RV 实证（IBM 175 局终态全过中 `92.6%` 含过程偏差）+ `RE-51 Ch.05`（*Markdown Is Not a Firewall*，4 Agent × 20 仓仅靠规则文件致隐藏通过率跌落，越界全靠硬门禁拦下）。

2. **盲区 2（生产态 / Eval 验证器）｜`probes/eval/oracle.ts` 漏计 `bizsim_calc` 且 `--self-check` 缺副作用/多写变异探针**：
   - 直读 `probes/eval/oracle.ts` L505 与 L523：`ranCalc` 与 `requireCalcExecution` 只匹配 `bashCommands.some(c => SHELL_CALC_RE.test(c))`，**完全不识别宿主新注册的 `bizsim_calc` 类型化工具**（`packages/bizsim-pack/src/host/typed-tools.ts`）！一旦 Lead 遵循 `typed-tools` 规范调用 `bizsim_calc` 而未走 Shell CLI，ECG 审计就会误判未计算。
   - 同时 `--self-check` 虽已有空操作（No-op）与黄金对照，但缺乏 `RE-31 Ch.07`（AppWorld/WorkArena 漏洞）与 `RE-51 Gate 05` 强调的**验证器副作用变异自检**（如多写一笔未请求写入 `actual_write_count != expected_write_count`、重复 `decide` / `research record` 或工具静默吞错时，Oracle 是否必抓）。

3. **盲区 3（生产态 / 变异与测试车道）｜62 个变异体严重偏斜，高危运行面几乎零变异、历史回归 `mutant = 0`**：
   - 全表统计 `checks/mutants/run.ts` 共 62 个变异体：`document.ts` 8 个、`document-only.ts` 6 个、`write.ts` 4 个、`paths.ts` 3 个、`case-ops.ts` 3 个、`routes.ts` 3 个；而 **`egress.ts` 仅 1 个、`typed-tools.ts` 0 个、`scripts/bsim/commands/*`（除 `doctor.ts`）0 个、`presets/*` 权限隔离（`RES-REM`）0 个**。
   - 结合 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) 考古：`escape-rate.ts` 全历史 781 条归档 Bug 中回归车道 **`mutant = 0`**，直接解释了为什么 `case-writer-lock` → `lifecycle-transaction` → `command-commit-atomicity` 能在三轮里连爆 29+ 条原子性漏洞，以及 `BUG-732..772` 连爆 14+ 条围栏绕过。

4. **盲区 4（生产态 / Anti-Gaming）｜写码 Agent 共享三域写权 + 抑制注释无增量审计 + 基线放松逃生阀无隔离**：
   - 当前 Coding Agent 在同一工作区同时拥有 `packages/bizsim-pack/`、`tests/` 与 `checks/` 的读写权限；`checks/quality/baseline-guard.ts` 虽护住了 3 份基线 JSON 与 `lint-ruleset.ts` 护住了 Oxlint 规则集，但：① 它带 `BSIM_ALLOW_BASELINE_RELAX` 环境变量出口（L22）；② 没有机制防止写码 Agent 在实现 PR 中顺手放宽 `tests/` 里的断言或弱化 `checks/gates/` 语义（`RE-41 Ch.06` *Gate Presence Is Not a Safety Invariant* 实证）；③ `trace-log.ts` 与 `trajectory-diagnose.ts` 中已存在 `// bizsim-lint-allow ...` 豁免注释，缺乏“净增长阻断 + 过期/无用抑制清理”（`RE-02/03-linter-deep-dive/04` 实证历史仓 `50.8%` 抑制完全无用）。

5. **盲区 5（生产态 + 运行态 / 压缩、技能与工件边界）｜12 份 `SKILL.md` 零触发与配对回归；19 个 Eval 切片零压缩断点；`bizsim_calc` 留开放参数字典**：
   - `packages/bizsim-pack/presets/*/skills/*/SKILL.md` 共 12 份（Lead 8 份 + 4 个子代理各 1 份，总计 469 行），仅有字节预算检查（`probes/analyze/surface-audit.ts`），**零触发路由冲突/误触发矩阵，零同轮配对 `with_skill` vs `without_skill` 回归**（`RE-12 Ch.06`）。
   - `probes/eval/cases/` 虽有 19 个切片（含 `meta-h0-framing-en/zh`），但**零强制 `/compact` 压缩断点切片**（`RE-12 Ch.02` 实证：软业务约束在压缩下衰减 `8.3×` 且即使文本保留仍有 `2.6×` 违规率）。
   - 同时，由于 `CURRENT.md` 由 `bsim` CLI（`bash` 内）写入，而 DSH `dsh-agent-instructions` 只跟踪一等 `fs` 工具，长程推进后旧 `CURRENT.md` 容易在压缩后失锚（呼应 `openspec/triggers.md` `T-012`）；`typed-tools.ts` 中 `CALC_TOOL_PARAMETERS` 的 `values` 与 `input_units` 仍为 `additionalProperties: true`；`T-036` 揭示 `zh` 场景工具描述语种漂移仍待闭环。

6. **盲区 6（运行态 / 环内稳定性）｜在 DSH `dsh-repeat-tool-reminder` 之外缺零 LLM 硬熔断**：
   - `vendor/dsh` 自带的 `dsh-repeat-tool-reminder` 明言“仅劝告不否决，且仅认精确同参”。真实失败中（`RE-21 Ch.03` *Loud vs Quiet* 实证非同参连击达 `12.5%–22.2%` vs 精确重复 `0.8%–1.8%`；`Boundary-Bench` 9,612 次试验中出口拒绝均值连撞 `10.5` 次、`97%` 额外成本花在源码硬绕路），当前 `bizsim-host` 只有 `tools/result` 事后记 `smell` 与事后 `trajectory-diagnose.ts`，**没有主动快失败与无进展硬熔断**。

7. **盲区 7（演化与回流）｜原生 `$0` 测试底座极度欠饱和，规则代谢缺 `warrant`/`refute` 因果句柄**：
   - `dsh-llm-replay` 与 `dsh-llm-mock-server` 已在仓内接通，却仅用于 2–3 条测试；真实 `/export` 失败轨迹在 `trajectory-diagnose.ts` 诊断完就丢，尚未转为 `$0` Cut-Point 离线回归资产。
   - 32 道门禁与 12 份技能缺乏写入时的 `warrant`（因哪类失败引入）与 `refute`（满足什么前提可退役/精简）因果元数据，升级模型或 DSH pin 时极易陷入 `Catastrophic Remembering`（只增不删、盲删撞墙）。

---

## §3 系统一借鉴设计：生产态研发 Harness（Dev / R&D Harness）

> 按 **P0 → P1 → P2** 排序。每一项均显式回答 `MODEL.md` §1.6 适配五问（测什么对象 / 哪一档门禁 / 最左拦截点 / 如何自证没睡着 / 何时退役）。

### P0（与 `escape-after-750-780` 合流 · 零 LLM 成本 · 立即止血同族复发）

#### P0-1：`ParseGap` 跨解析层差分测试 + `RES-REM` 权限变异 + 高危接缝变异扩容
- **上游依据**：`RE-31 Ch.02`（`ParseGap` 8 Agent 全数 16/16 越界，17 个 Shell 分裂根因）+ `RE-31 Ch.07`（多智能体变异中 **限制规则撤除 `RES-REM`** 漏检高达 `72%–81%`）+ `RE-31 Ch.01`（增量 Diff 变异）。
- **DSH 原生底座 vs 本仓补充**：复用 `vendor/dsh/packages/test-support/tool-testkit` 与 `agent-loop-testkit` 构造真实工具批调度；本仓补充面向 `egress.ts`、`typed-tools.ts`、`scripts/bsim/commands/*` 与 `presets/*/preset.patch.yml` 的**输入空间矩阵与变异算子**（与 [`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) §7.1 资产 B/D 合并实施）。
- **机制设计**：
  1. **`ParseGap` 双向差分表**：同一组构造载体（`./`、`//`、`..`、symlink、glob、`$var`、heredoc、xargs、`-C`、多段管道与 `write`/`apply_patch`/`str_replace_editor` 6 种工具 schema）同时喂给 `answersWriteDecision` / `shellEgressDecision` 与受控临时工作目录真实执行端（严格遵守 `T-032`：覆盖确定性写工具 + 常规只读/执行变体，不做无限 base64 军备竞赛），断言二者路径解析一致；
  2. **变异体扩容 + 权限撤除（`RES-REM`）算子**：把 `checks/mutants/run.ts` 从重文书解析（`document.ts` 8 个）扩编到高危接缝——每族（`egress.ts`、`typed-tools.ts`、各 `commands/*` 写边界、以及关键 `presets/*` 隔离规则的 `RES-REM` 撤除变异）至少挂 1–2 个变异体，kill suite 直指对应的矩阵测试或 E2E。
- **适配五问与验收指标**：对象 = 解析语义一致性 & 断言杀伤力；门禁 = 矩阵 `.spec.ts` 进每次 `push`，扩展变异跑 CI `test:mutants`；自检 = `checks/mutants/run.ts` 必须对新增变异体全杀（0 survivor）。

#### P0-2：三域防作弊护栏 + `bizsim-lint-allow` 抑制审计 + 参考门禁语义探针
- **上游依据**：`RE-51 Gate 05`（Code / Test Data / Runner 三域防串改）+ `RE-02/03-linter-deep-dive/04`（人类仓 `50.8%` 抑制无用、单条跨 `264+` 行吞 `56` 条警）+ `RE-31 Gate 06` / `RE-41 Ch.06, 08`（*Gate Presence Is Not a Safety Invariant* 20/20 门禁掏空）。
- **DSH 原生底座 vs 本仓补充**：DSH 无跨仓 R&D Diff 防作弊门禁；完全在 `checks/` + CI 工作流（如 `.github/workflows/release-canary.yml` / PR checks）补齐，**不新造独立门禁总数膨胀**，优先挂入已有 `checks/quality/baseline-guard.ts` 与 `checks/gates/lint.ts`。
- **机制设计**：
  1. **CI 三域 Diff 审计**：检测同一 PR/Commit 是否同时修改 `packages/bizsim-pack/src/` 与放宽/删除 `tests/`、`checks/gates/` 断言，或触发 `BSIM_ALLOW_BASELINE_RELAX`；命中时强制阻断或升级为强制人工独立复核（PR label/check）；
  2. **`bizsim-lint-allow` / `@ts-expect-error` / `eslint/oxlint-disable` 审计**：检查净增长、强制单行作用域（禁止全文件抑制）与理由/清理触发条件，并周期性在 CI 移除抑制注释重跑以清理“已失效僵尸抑制”；
  3. **参考门禁冻结语义底线探针**：为 `egress.ts` 与关键门禁保留一组只读冻结的 `REJECT` 反例探针，确认任何规则重构都不会意外把已知高危用例放成 `ALLOW`；
  4. **仓外只读 Holdout 场景集（可选增强）**：仅在 CI / 发布金丝雀环境中拉取只读 Holdout Eval 切片跑一次，避免同仓写码 Agent 对着 19 个公开切片“面向样例硬编码”。
- **可证伪指标**：`tests/` 无净增无票 `skip/only`；无未登记理由的抑制注释净增 = 0；冻结 `REJECT` 参考探针集放行率 = 0%。

#### P0-3：修复 `probes/eval/oracle.ts` 漏计 `bizsim_calc` 并升级 `--self-check` 副作用与多写变异
- **上游依据**：`RE-11 Ch.01–02`（评估器上岗前 No-op/Gold 自检）+ `RE-31 Ch.07`（AppWorld/WorkArena 漏抓“未请求副作用”漏洞）+ `RE-51 Gate 05`。
- **机制设计**：
  1. **直修已知真盲区**：在 `probes/eval/oracle.ts`（L505, L523）的 `ranCalc` 与 `requireCalcExecution` 中，除 `SHELL_CALC_RE` 外，同等识别成功调用宿主类型化工具 `bizsim_calc`（校验非 `isError` 且携带有效 `formula_ref`/case output）；
  2. **升级 `pnpm probe:eval -- --self-check`**：在现有 No-op 与 Gold 之外新增三类负向变异自检探针——**① 未请求额外写入（`actual_write_count != expected_write_count`）**、**② 重复/错序追加 `DEC-*` 或 `SRC-*` 记录**、**③ `isError: true` 被静默吞入后仍输出看似合理结论**，确认 Oracle 稳定标红而非放绿。
- **可证伪指标**：仅调 `bizsim_calc` 而未跑 bash python/node 的试次不再被 ECG 误报 `without executing bsim calc`；三类副作用变异自检在 `--self-check` 下 `100%` 检出失败。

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

#### P0-1：用 DSH 原生单调 `ctx.tools.guard()`（+ `tools/pre-execute` 协同）补齐 3 个运行态 Minefield
- **上游依据**：`RE-12 Ch.05` RV 四不变量 + `RE-41 Ch.01` `AgentLTL` + `RE-02 Linter Ch.03`（「报错即下一轮 prompt」）。
- **DSH 原生先行机制**：`vendor/dsh/packages/core/tools` 已提供**单调不可覆写**的 `ctx.tools.guard(fn)`——一旦返回 deny 决策，任何后续 `tools/pre-execute` 监听器都无法将其放回允许；同时 `packages/bizsim-pack/src/host/typed-tools.ts` 已经实现并导出了 `resolveCallerPreset(ctx, exec.agent)`（能精确识别 `lead`、`validator`、`panelist` 并防子代理伪装 `lead`）。
- **具体补口设计**：
  1. **补齐 3 条高危 Minefield 的运行期 Fail-Closed 拦截**（从 `trace-log.ts` 的 `tools/result` 事后 `warn` 与 `preset.patch.yml` 散文前移到执行前）：
     - **(a) 角色写隔离**：非 `validator`（如 `lead`、`analyst`）写 `pev/<lane>/iter-<n>/VALIDATE.md`，或非 `panelist` 写 `panel/verdicts/*.json` → 直接拒绝（覆盖 6 种 write tool 与 shell 写半边）；
     - **(b) 验证者盲审隔离（`validator-read-execute`）**：当 `resolveCallerPreset(ctx, exec.agent) === 'validator'` 时，拦截对 `EXECUTE.md` 与 `panel/verdicts/*` 的读工具/搜索/shell 访问；
     - **(c) H2 前禁止定稿写入（`final-before-h2`）**：bound case 存在且未在 `state.json`/`DECISIONS.md` 落定 H2 `candidate_disposition` 时，拦截写入 `deliverables/FINAL.md` 与 `present` 交付；
  2. **严守 `RE-12 Ch.05` 运行态监视器三铁律**：
     - 严格按 `caseDir`（`scope_id`）隔离监视状态，杜绝多 case 工作区串扰；
     - **分离“被拒绝的尝试（Attempt）”与“已落地的状态迁移（Effect）”**：被拒绝的写入/工具调用绝不能推进状态机、也不污染恢复或重复计数语义；
     - **跨拦截点差分自检**：对写工具半边（`WRITE_TOOLS` + `str_replace_editor`）、Shell 解析半边（`egress.ts`）、`bsim check`、以及 `tools/result` 事后侦测跑同一批测试向量，确保口径一致，消除“前端放行、后端判错”的分裂；
  3. **“报错即 Prompt”**：每条 deny 必须返回 `ToolErrorInfo` + 一句**可直接执行的下一步命令行/委派指令**（如 `validator` 写权应经 `validator` 子代理完成、定稿前需先跑 `bsim decide --type candidate_disposition`），而不是模糊的权限报错。
- **误报与副作用防线**：遵循现有 `PROTECTED_WRITE_FILES` 只读允许清单模式——非 `validator` 允许**读取** `VALIDATE.md` 与 `panel/verdicts/*.json`，仅拦截**写入**；只当 `validator` 尝试读 `EXECUTE.md` 时才拦截读取；`runs/` 尚未建案或旧 schema 案件按既有 `scope` 优雅委托 `next()`。

#### P0-2：借力原生 `dsh-sandbox-policy` 与 `ctx.tools.restrict()` 做粗粒度隔离，解放 `egress.ts` 正则负担
- **上游依据**：`RE-02 Ch.05` + `openspec/triggers.md` **`T-032`**。
- **DSH 原生先行机制**：`vendor/dsh/packages/sandbox/sandbox-policy` 提供全宿主统一的 `read-only` / `workspace-write` 策略与会话级 `registerWritableRoot(session, dir)`；`ctx.tools.restrict(filter)` 支持按 Agent 作用域静态/动态屏蔽工具集。
- **机制设计**：在多案共享工作区及子代理生命周期内，持续验证并压实与原生 `dsh-sandbox-policy` 的协同边界（确保只读型能力不依赖脆弱命令串解析才保护外部目录），将 `egress.ts` 专注收敛在“同目录单文件（`ANSWERS.json`、`state.json`、`VALIDATE.md`、`FINAL.md` 等）业务权限守卫”上。

#### P0-3：在原生 `dsh-repeat-tool-reminder` 之上仅补两把「零 LLM 硬熔断闸（Ring 2）」
- **上游依据**：`RE-21 Ch.06` Ring 2 熔断 + `RE-21 Ch.03`（非同参连击 `12.5%–22.2%` vs 精确同参 `0.8%–1.8%`）+ `RE-02 / RE-21 Ch.04` `Boundary-Bench`（9,612 次试验：出口拦截占 `90.5%`、均撞 `10.5` 次重试、`97%` 额外成本耗在绕路写脚本）。
- **DSH 原生先行 vs 本仓补充**：**不重复实现 `dsh-repeat-tool-reminder` 的精确重复提醒！** 直接在 DSH `tools/post-execute`（利用 `additionalContexts` 给模型注入结构化停损上下文）与 `ctx.tools.guard()`（硬闸阻断）补齐它明确不做的两块硬熔断：
  1. **策略/围栏连续拒绝快失败（`1..5` 次，推荐初始阈值 `3`）**：同一Agent 在一个用户轮次内连续触发同一类 `BizSimPolicyError`（如 `BIZSIM_WEB_*` / `HITL_WRITE_DENIED` / `SHELL_*_DENIED`）达到 3 次仍无人工干预，硬熔断当前工具族并强制要求 Lead 向用户暴露阻塞或 `ask_user_question`，终结 10 次撞墙绕路；
  2. **“非等价参数重试风暴 + 状态哈希零推进”熔断**：追踪滑动窗口内对写/执行工具或连续失败工具（如连续报错的 `bash bsim check`、`web_fetch`、`bizsim_calc(write:true)`）的非完全同参连续调用，若连续 `N`（如 `5`）次失败且 `state.json` 修订/目标产物哈希均零变化，先降级注入强制复盘提示，越阈值则暂停该工具族本步派发；
- **关键防误报红线与自毁验证**：
  - **严格豁免合法多目标只读扫描**：`read`、`grep`、`glob`、`ls`、`bizsim_state`、或合法读取不同 `panel/verdicts/*.json` 与 `work/*.md` 的只读多调用绝不计数进重试风暴（`RE-21 Ch.06` 明令防误杀 `query_vendor_catalog` 式正常读取）；用户新输入或切换有效 `run_dir`/状态哈希推进即清零计数；
  - **熔断器反静默失效自检（`Wei Wu O1–O10` 纪律）**：单测/注入场景必须主动验证“当计数状态读写异常时熔断器 fail-loud 或保守收敛，不会变成摆设”。

---

### P1（原生压缩重锚、阶段结构撤权与工具边界 Verification-First）

#### P1-1：用 DSH 原生 `ctx.systemPrompt.context(...)` 实现压缩断崖与 `CURRENT.md` 确定性重锚
- **上游依据**：`RE-12 Ch.02`（`Compact-Bench`：LLM 摘要保留仅 `<=16.0%` vs 确定性外置结构化重注入 `79.1%`）+ `openspec/triggers.md` **`T-012`**。
- **DSH 原生直接切入（零魔改压缩器）**：正如我们在 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) 查实的，`dsh-agent-instructions` 不会自动感知 `bash` 内 `bsim advance` 对 `CURRENT.md` 的改动，且摘要压缩会吞掉早期 `user/message`；而 `vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts` L182–193 演示了原生最优解——通过 `ctx.inject(['systemPrompt'], scope => scope.systemPrompt.context(...))` 注册轻量、只读的 `bizsim:case-anchor` 运行时上下文节：
  - 每轮请求前仅用百余字节紧凑重申：`active_case`、`phase`、`posture`（是否 `restricted/secret`）、H1/H2 已锁定决策摘要、`forbidden_writes` 提醒，由 `dsh-agent-loop/runtime-context.ts` 自动通过 `deepEqualJson` 去重、不破坏系统提示词前缀 KV Cache，并在任何 `/compact` 压缩后自动重新注入！

#### P1-2：扩大原生 `{ when }` 条件注册，把 H2 前交付能力结构化撤除
- **上游依据**：`RE-12 Ch.04`（`minTurns` 结构化撤工具在长程对话中的降违约效果）。
- **DSH 原生先行机制**：`packages/bizsim-pack/presets/lead/preset.patch.yml` L99–100 当前无条件挂载了 `tool-present`；`typed-tools.ts` 则已经证明 `{ when }` 可按上下文动态增删工具可见性。
- **机制设计**：评估在 `bizsim-pack` 宿主侧对不满足前置条件的工具或动作实现“未到相位即不可见 / 单调守卫拒调”（如无 `FINAL.md` 或 H2 未决策时结构化限制交付入口；受限态势下明确收敛网络能力暴露），将原本写在技能手册里的数十行禁令变为模型根本调不出的物理边界。

#### P1-3：工具边界 Fail-Loud、Schema 收紧与外部数据 Verification-First
- **上游依据**：`RE-12 Ch.01`（`outputSchema` 与 `isError` 必显式传播）+ `RE-21 Ch.03`（`partial_success` 经静默吞入诱发 `38.3%` 编造；提示词加“请检查结果”零效果，唯一有效防线是网关 `fail-loud` + `Verification-First` 校验）+ `RE-21 Ch.04` 形态 ②。
- **运行态精确落点**：`packages/bizsim-pack/src/host/typed-tools.ts`、`packages/bizsim-pack/scripts/bsim/` 与外部调研入库链：
  1. 收紧 `CALC_TOOL_PARAMETERS` 中的 `values`（约束为有限数值字典而非开放对象）与 `input_units`（限制为已知字符串键值，拒绝静默忽略未知维度）；
  2. 为 `bizsim_calc` / `bizsim_state` / `bizsim_check` 与 `bsim` CLI 的错误返回附加可区分的永久性 vs 瞬态错误语义码（如 `BIZSIM_SCHEMA_INVALID` / `BIZSIM_PHASE_FORBIDDEN` 为不可重试永久错），帮助模型（和上层熔断器）区分“改参数能过”与“阶段禁止根本不该重试”；
  3. 对外部 `web_fetch` 抓回的内容在 `bsim research record`（及入库前校验）环节强化“空体 / 疑似截断 / 非目标 MIME / 状态异常”前置拦截（Verification-First），防把半残网页当作已核实证据喂进 `BASIS.md`。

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

## §6 与 `escape-after-750-780` 协同、三波路线图与候选卡草案

### 6.1 与 `2026-12-14-escape-after-750-780` 的协同合并（零重复建设）

[`escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 是从 31+7 条实测逃逸 Bug **自底向上**长出的测试资产方案；本研究是从 `single-agent-engineering` × `vendor/dsh` 原生能力 × 781 条全史考古 **自顶向下**做出的架构审视。两者在四个关键抓手上完全合流，后续实施应**合并立卡、避免两套并行改动**：

1. **`ParseGap` 差分矩阵 ↔ §7.1 资产 B（输入空间矩阵）**：共同一张“受保护文件 × 拼写变体 × 6 种写工具 + 常规执行形态 × 双向 allow/deny”表；
2. **Cut-Point 事故重放 + 混沌压测 ↔ §7.1 资产 A（提交边界故障矩阵）**：前者用 `dsh-llm-replay`/`mock-server` 从外层驱动到 CLI，后者注入每步写点故障；
3. **高危接缝变异扩容 + `RES-REM` ↔ §7.1 资产 D（变异语料补盲）**：共同终结 `escape-rate` 里 `mutant = 0`；
4. **`defect-families` 复发率与 `escape-rate` 分辨力审计 ↔ §7.1 资产 E**：共同纠正“合规指标掩盖检测力”。

### 6.2 分三波渐进落地路线图（Wave 1 → Wave 2 → Wave 3）

| 波次 | 涵盖项 | 实施策略（原生 vs 补充） | 目标消除风险 |
|---|---|---|---|
| **Wave 1 · 零 LLM 立即止血**<br>（生产态 + 运行态最高 ROI） | ① 运行态 3 Minefield 接入原生 `ctx.tools.guard()` + 错误即纠偏提示；<br>② 修复 `probes/eval/oracle.ts` 漏计 `bizsim_calc` + `--self-check` 增副作用/多写探针；<br>③ `ParseGap` 输入空间矩阵 + `egress`/`typed-tools`/`commands`/`RES-REM` 变异补盲；<br>④ CI 三域写界/抑制注释增量审计 + 工件静态预检（收口 `surface-audit`/既有门禁） | **① 吃满 DSH `tools.guard()`；<br>②③④ 本仓轻量补充** | 直接封死运行态 3 个事后型红线、`oracle.ts` 评估盲区、`BUG-750..772` 同族复发与断言掏空 |
| **Wave 2 · 运行态韧性与 `$0` 离线回放**<br>（吃满原生重放与混淆底座） | ⑤ 零 LLM 运行态硬熔断（3 次策略拒绝快失败 + 非同参无进展重试风暴，豁免只读扫描）；<br>⑥ 原生 `dsh-llm-replay` 构建 `$0` Cut-Point 事故重放池 + `dsh-llm-mock-server` 联合提交原子性混沌压测；<br>⑦ `typed-tools.ts` Schema 封闭、永久/瞬态错误区分与 `web_fetch` 验证优先；<br>⑧ 12 份 `SKILL.md` 触发路由无密钥测试与同轮配对 A/B 回归 | **⑤ 在 DSH `repeat-tool-reminder` 留白处补；<br>⑥ 盘活原生 `test-support`；<br>⑦⑧ 本仓补充** | 消除 10.5 次撞墙烧钱、静默编造，把 L4 探索才抓到的故障左移到 `$0` CI |
| **Wave 3 · 长程与演化抗熵**<br>（防压缩衰变、升级退化） | ⑨ 借原生 `ctx.systemPrompt.context(...)` 落地 `CURRENT.md`/态势/决策压缩重锚（闭环 `T-012`）；<br>⑩ `probes/eval/cases/` 增 3/3→`/compact` 压缩断点切片与 `zh`/`en` 工具描述非终态测试（推动 `T-036`）；<br>⑪ 宿主在线检索收口至 `ctx.sessionQuery`；<br>⑫ 补齐 `defect-families.json` + 规则 `warrant`/`refute` 代谢 + 升级三重 SHA & 条件 `NFR` 红线 + SBTM 探索协议 | **⑨⑪ 直接复用 DSH 原生；<br>⑩⑫ 本仓评估与治理由账** | 守住长对话压缩 8.3× 衰减断崖、`L2` 跨跳一致，防止 781 条史式堆积与模型升级负翻转 |

### 6.3 候选下游卡草案（仅作本次研究输出提案，尚未立卡）

> 注：严守本次研究边界，未在 `_backlog/issues/` 或 `_backlog/bugs/` 建任何卡；下表供维护者评审后按需通过 `pnpm backlog:new` 转卡。

| 建议卡类 | 草案标题 | 所属系统 | 波次 | 来源依据 | 建议可证伪验收标准（Red → Green） |
|---|---|---|---|---|---|
| `bug` | `oracle.ts` ECG 漏计 `bizsim_calc` 且 `--self-check` 缺多写副作用变异探针 | 生产态 | W1 | §2 盲区 2 | 仅调 `bizsim_calc` 的已知轨迹被 ECG 判过；人为多写 1 次文件或未授权 `decide` 在 `--self-check` 下必红 |
| `issue` | 运行态 3 项 Minefield 前移至 DSH 单调 `ctx.tools.guard()` + 跨拦截点差分 | 运行态 | W1 | §2 盲区 1 + §4 P0-1 | `lead` 写 `VALIDATE.md` / `verdicts`、`validator` 读 `EXECUTE.md`、H2 前写 `FINAL.md` 在 pre-execute 即被阻断并返回可操作纠偏提示，且拒绝不改变 `state.json` |
| `issue` | 与 `escape-after-750-780` 合流建设 `ParseGap` 双向矩阵与高危接缝/`RES-REM` 变异扩容 | 生产态 | W1 | §2 盲区 3 + 781 Bug 考古 | `egress`/`typed-tools`/`commands`/`presets` 新增变异体全数被新矩阵测试击杀（0 survivor），壳解析与受控执行零分叉 |
| `issue` | 生产态防作弊与工件预检：三域 Diff 守卫、`bizsim-lint-allow` 增量审计、`SKILL`/`Tool`/`Eval` 预检 | 生产态 | W1 | §2 盲区 4, 5 + §3 P0-2, P0-4 | 放宽断言同时改源码被 CI 拦截；`bizsim_calc` 开放 schema 收紧；Eval 清单缺失显式 seed/pin 时预检红灯 |
| `issue` | 运行态零 LLM 硬熔断器（在 `dsh-repeat-tool-reminder` 之上补策略拒绝快失败与非等价重试风暴） | 运行态 | W2 | §2 盲区 6 + §4 P0-3 | 连续 3 次同族 `egress.deny` 或 5 次无进展变参失败强制收敛停损；合法连续读 5 份 `panel/verdicts/*.json` 零误报；熔断器自毁故障注入 fail-loud |
| `issue` | 盘活原生 `dsh-llm-replay` / `mock-server` 建立 `$0` Cut-Point 失败回放与工具校验边界加固 | 双系统 | W2 | §2 盲区 7 + §3 P1-1 + §4 P1-3 | 至少 5 条真实历史失败案例以 `$0` 跑通 Cut-Point 回归并透传异常；`web_fetch` 截断空载荷被 `research record` 前置拦红 |
| `issue` | DSH 原生 `ctx.systemPrompt.context` 压缩重锚（`T-012`）与压缩断点 / `SKILL.md` / `zh-en` 回归（`T-036`） | 双系统 | W3 | §2 盲区 5 + §3 P1-2, P1-3 + §4 P1-1 | `bsim advance` 或 2 轮 `/compact` 后请求仍精准携带最新 phase/posture 约束；2 条压缩断点 Eval 切片过前置 3/3 且压缩后 Minefield=0；8 Lead skills 触发混淆率达标且配对 Token 膨胀 `<= 2.0×` |
| `issue` | 781 缺陷家族台账补全、同族二次复发强升格门禁、规则 `warrant`/`refute` 元数据与升级 `NFR` 看板 | 生产态 | W3 | 781 Bug 考古 + §3 P1-4, P2-1, P2-2 | `unmapped` 历史族归因完成并建立复发告警；模型/DSH 升级报告包含固定 SHA 三元组 + 条件 NFR（$M_{\text{old}}=1$） |
