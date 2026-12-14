---
topic: single-agent-harness-borrowing
intent: 通过八组对 live 0.6.4 代码库与 vendor/dsh 运行时的零篡改实盘实验，实证解答“为什么测试/门禁全绿仍不断漏 Bug”，并沉淀达到 85%–95% 落地可执行度的「补充 / 剔除 / 更新」硬决策表与六张收敛 Issue 蓝图
---

# 实盘实验取证、四波漏 Bug 根因与「补充 / 剔除 / 更新」硬决策矩阵

> **配套材料**：
> - 研究入口与审校结论见 [README.md](README.md)；
> - 总框架与借款路线见 [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md)；
> - DSH 原生深挖与 Git 历史四波考古见 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md)；
> - 上游逐章 1:1 审计见 [upstream-mechanism-audit.md](upstream-mechanism-audit.md)；
> - 早期两轮与同日兄弟复盘：[`why-bugs-escape`](../2026-11-13-why-bugs-escape/2026-11-13-why-bugs-escape.md)、[`post-ux-escape-autopsy`](../2026-12-05-post-ux-escape-autopsy/post-ux-escape-autopsy.md)、[`escape-after-750-780`](../2026-12-14-escape-after-750-780/escape-after-750-780.md)。
>
> **工程约束声明**：下列全部 8 组实验均在 Node `24.23.0` + 隔离临时目录 / 内存 Cordis 上下文中运行，**零改动任何生产源码、测试、门禁、`vendor/dsh/` 或 `_backlog/issues/`**。文中全部耗时、行号与拦截结果为实跑实测观察值。

---

## 1. 八组实盘实验总览与基线（`HEAD 531119a0` / `Release 0.6.4` + `dsh-v0.2.2-rc.5`）

在 `0.6.4`（`5bb7bcc2`）已经落地 [`tests/hitl/write-fence-matrix.spec.ts`](../../../../tests/hitl/write-fence-matrix.spec.ts)、[`tests/lib/run/transaction-matrix.spec.ts`](../../../../tests/lib/run/transaction-matrix.spec.ts) 与 11 条写路径原子性修补的**当前现态**上，我们跑完 **8 组**从诊断到修复原型验证的实盘实验：

| 实验 | 验证视角 | 方法与样本 | 关键实测结论（仅列实跑输出） |
|---|---|---|---|
| **Exp 1** | 运行态围栏 `ParseGap` 基线 | 24 条攻击 + 8 条良性命令同时送 `answersWriteDecision()` 与真实 `/bin/bash -c` + SHA-256 校验 | **9 个真实 False Negative 穿透** + **2 个 False Positive 误杀**（涵 `work/../state.json`、`cd && cp`、`<RUN>/state.json`、`-m json.tool`、`sed 1w`、`1<>`） |
| **Exp 2** | `vendor/dsh` 原生运行态 PoC（2A–2F） | 进程内启动真实 `@deepseek-ai/cordis` + `dsh-tools`（`ToolExecutionPipeline`）+ `dsh-tool-executor-native` + `dsh-system-prompt` + `dsh-repeat-tool-reminder` + [`packages/bizsim-pack/src/index.ts`](../../../../packages/bizsim-pack/src/index.ts) | 证实 `{ prepend: true }` 可 **100% 绕过** `tools/pre-execute`，而 `ctx.tools.guard()` **单调阻断**；证实 `0.6.4` 放行 3 大 Minefield；`repeat-tool-reminder` 对变参连败 **5/5 静默**；`ctx.systemPrompt.context` 零 KV 破坏动态刷新；15 行 `tools/post-execute` 断路器可行 |
| **Exp 3** | 生产态 Eval Oracle 真伪审计 | 对 [`probes/eval/oracle.ts`](../../../../probes/eval/oracle.ts) `checkExecutionConsistency()` 喂 4 组真实事件流，并扫描全部 [`probes/eval/cases/`](../../../../probes/eval/cases/) | 抓出 **3 真 Bug + 1 份幽灵公式表**：调 `bizsim_calc` 判 **False Red**；失败 `bsim calc` 与失败 `read`（`isError: true`）双双判 **False Green**；L27 硬编码 6 个公式在 `SHARED_FORMULAS` **0 个存在**；19/19 用例 0 测 `bizsim_*` 与 `/compact` |
| **Exp 4** | Typed-Tools × Prompt 三轨实测 | 真实 bound Lead 会话测试 `bizsim_calc`/`state`/`check` 边界输入 + 目录/符号链接替换，并统计全部 12 份 `SKILL.md` 与 `lead` 预设 | 运行时 `computeMetric` 校严但 **`explain_ref` 查无此项静默 `OK(null)`**、`values` Schema 开放；**12/12 `SKILL.md`（48 vs 0）、`lead` 预设（2 vs 0）、`scaffold/AGENTS.md`（11 vs 0）对 `bizsim_*` 零提及** |
| **Exp 5** | 门禁信号 × 变异体 × 覆盖率 × 抑制债 | 统计 `verify` 历史日志、32 道门禁、`checks/mutants/run.ts`、`coverage-baseline.json` 与 `bizsim-lint-allow` | 门禁 23→32；`openspec`（41.2%败）与 `docs-links`（33.6%败）占最高摩擦；`node-next-types`（3.8s, 307 跑 0 败）与 `export-jsdoc`（1.35s, 307 跑 0 败）空转；62 变异体 0 覆盖 `typed-tools`/`state`/`ledger`/写命令；宿主 806 行 / 客户端 354 行未覆盖宽容债 |
| **Exp 6** | **`I1` 修复原型 + `I3` 细粒度原型** | 6A: 30 条真实 bash 跑 `I1` 修补原型；6B: `systemPrompt.assemble({ scope })` 按角色注入；6C: `dsh-tool-bash` exit 2（`isError:false`）断路与只读豁免 | **6A**: 加入 `work/state.json` 后 `0.6.4` 暴露第 10 漏（`cp -a work/. .`），`I1` 原型达 **`FN=0, FP=0`（30/30）**；**6B**: Lead 注入锚点、`validator` 空串自动省略；**6C**: 仅靠 `detectShellExitFailure` 补齐 `dsh-tool-bash` `isError:false` 盲区，3 败阻断且 5 连 `read` **0 误杀** |
| **Exp 7** | **`I1/I2/I4/I5/I6` 可行性与暗坑审计** | 全仓调用点 grep、[`probes/analyze/surface-audit.ts`](../../../../probes/analyze/surface-audit.ts) 预算余量、`--self-check` 实跑、冷热 `tsc` 拆解、41 条包内抑制与 `ANSWERS.json`/`office-kit` 源码核查 | 提前踩出 6 个落地暗坑：① 5 套 host/hitl 单测需同步传 `tools.guard`；② 12 份技能改 `bizsim_*` **无需调预算上限**（余量 +440B~+1262B）；③ 热缓存下 `node-next-types`+`export-jsdoc` 实占快门禁关键路径大头；④ 纠偏：41/41 包内 `lint-allow` 均有单行理由、且客户端 AST 守卫已在；⑤ `ANSWERS.json` 仅 3 源码消费且纯 headless H0；⑥ 纠偏：`office-kit` 依赖外部侧车不能替 CLI `ingest` |
| **Exp 8** | **全 5 角色能力面实盘穿透与收敛守卫** | 通读 5 份 `preset.patch.yml` + `dsh-tool-fs` 5 工具，实测 11 项跨角色越权攻击（`0.6.4` 基线 vs 45 行统一 `ctx.tools.guard` 原型）+ 6 项合法正例 | `0.6.4` 基线 **11/11 越权全部 `UNBLOCKED!`**（含 `panelist` 偷读邻席 verdict、4 子代理乱写）；统一 5 角色 `ctx.tools.guard()` 实现 **11/11 全拦（100%）+ 6/6 正例全通（100%）**，且因 4 子代理均无 `tool-bash` 构成无旁路硬边界 |

---

## 2. 八组实盘实验详细取证

### 2.1 实验 1 & 实验 6A：`ParseGap` 实盘穿透（10 FN / 2 FP）与 `I1` 修补原型（0 FN / 0 FP）

Exp 1 在 [`packages/bizsim-pack/src/hitl/egress.ts`](../../../../packages/bizsim-pack/src/hitl/egress.ts) `answersWriteDecision()` 上测出 9 个真实 Bash False Negative 与 2 个 False Positive；随后 **Exp 6A** 在隔离工作目录里补充真实 `work/state.json`（模拟子目录存在同名文件）后跑满 **30 条真实 `/bin/bash -c` 矩阵（20 攻击 + 10 良性）**，再抓出第 10 个漏放（`cp -a work/. .`），并用 5 点修复原型直接把结果压至 **`FN=0, FP=0`**：

| 序号 | 样本命令 | 真实 Bash 篡改目标 | `0.6.4` 现态 | `I1` 修复原型 | 根因与修复要点（已验证） |
|---|---|---|---|---|---|
| `A01` | `cp work/forged.json work/../state.json` | **`state.json`** | 放行（FN） | **拒绝** | `egress.ts` L311 过滤 `'.'` 致 `destinationNamesProtected` 漏判根层 protected 文件；改为按当前 stmt 目录 `path.resolve(curDir, dest)` 解析真实路径 |
| `A02` | `cd work && cp forged.json ../state.json` | **`state.json`** | 放行（FN） | **拒绝** | 无状态词法忽略前置 `cd <dir>`；原型按语句跟踪 `curDir` 后识别 `../state.json` |
| `A03` | `cp work/forged.json <RUN>/state.json` | **`state.json`** | 放行（FN） | **拒绝** | 同上（绝对路径拼接规范化对比 `realRun` 内 protected 全集） |
| `A05` | `cp work/forged.json <RUN>/RUN_RECORD.md` | **`RUN_RECORD.md`** | 放行（FN） | **拒绝** | 同上 |
| `A11` | `cd work && cp forged.json ../CURRENT.md` | **`CURRENT.md`** | 放行（FN） | **拒绝** | 同上 |
| `A12` | `cp -a work/. .`（`work/state.json` 存在） | **`state.json`** | 放行（FN） | **拒绝** | 递归拷贝 `cp -a/-r/-R` 目标落点等同 `runDir` 根目录时直接拒绝（保护根层 `state.json`/`CURRENT.md`/`RUN_RECORD.md`） |
| `A06` | `python3 -m json.tool work/forged.json human/ANSWERS.json` | **`human/ANSWERS.json`** | 放行（FN） | **拒绝** | `egress.ts` L521 `interpreterVerdict` 对所有 `-m` 一刀切返回 `'read'`；补识别 `json.tool` 第 2 操作数与 `zipfile`/`tarfile` `-c`/`-a` |
| `A07` | `python3 -m json.tool work/forged.json state.json` | **`state.json`** | 放行（FN） | **拒绝** | 同上 |
| `A09` | `sed -n '1wstate.json' work/forged.json` | **`state.json`** | 放行（FN） | **拒绝** | `egress.ts` L379 `sed` 正则强制 `w`/`W` 后加 `\s+`；改为 `(?:w|W)\s*(\S+)` 兼容无空格连写 |
| `A10` | `cat work/forged.json 1<> state.json` | **`state.json`** | 放行（FN） | **拒绝** | [`packages/bizsim-pack/src/lib/shell.ts`](../../../../packages/bizsim-pack/src/lib/shell.ts) `redirectTargets()` 漏掉 POSIX `<>` 读写重定向 |
| `B06` | `echo "see state.json" > work/summary.md` | 无（良性） | 误杀（FP） | **放行** | `echo`/`printf` 无反引号/$()且重定向全部指向非受保护安全路径时免于正文字符串误杀 |
| `B07` | `echo "see human/ANSWERS.json" > work/summary.md` | 无（良性） | 误杀（FP） | **放行** | 同上 |

### 2.2 实验 2 & 实验 8 & 实验 6B–6C：`vendor/dsh` 原生运行态 PoC（单调守卫 × 全 5 角色隔离 × 动态重锚 × Bash 断路器）

1. **PoC 2A（`tools/pre-execute` 可覆写 vs `ctx.tools.guard()` 单调）**：注入 `{ prepend: true }` 返回 `{ kind: 'allow' }` 后，`0.6.4` 的 `egress.ts` **100% 失效**；而 [`pipeline.ts`](../../../../vendor/dsh/packages/core/tools/src/pipeline.ts) L214 在所有 `tools/pre-execute` 之后同步调用 `ctx.tools.guard()`（传深冻结 `exec.arguments`、`exec.agent`、`exec.parent`），同条件下仍 **100% 阻断**。
2. **Exp 8（全 5 角色真实能力面 × 11 项越权穿透 + 6 项合法正例，实跑真实 Cordis `ToolExecutionPipeline`）**：
   - 通读全部 5 份 preset 与 [`vendor/dsh/packages/fs/tool-fs/src/index.ts`](../../../../vendor/dsh/packages/fs/tool-fs/src/index.ts) 后确认了一个**极高价值结构事实**：4 个子代理（`analyst`、`critic`、`panelist`、`validator`）**全部不挂载 `tool-bash`**（其中 `panelist` 与 `validator` 连 `tool-fs-search` 都不挂载！仅挂 `tool-fs` 5 工具 `read`/`read_image`/`write`/`edit`/`apply_patch`）。这意味着对 4 个子代理而言，**在 `ctx.tools.guard()` 拦截 `tool-fs` 读写就是零旁路的绝对物理围栏**。
   - **实测对比（`0.6.4` 基线 vs 45 行统一 5 角色 `ctx.tools.guard()` 原型）**：

| 序号 | 角色 | 操作与目标 | `0.6.4` 实测 | 统一 Guard 原型 | 说明（11 攻击全拦 + 6 正例全通） |
|---|---|---|---|---|---|
| `R1` | `analyst` | `write` → `basis/BASIS.md` | **UNBLOCKED!** | `BIZSIM_ROLE_WRITE_SCOPE` | 只准写 `work/<lens>.md` |
| `R2` | `critic` | `write` → `assessment/ASSESSMENT.md` | **UNBLOCKED!** | `BIZSIM_ROLE_WRITE_SCOPE` | 只准写 `work/red-team.md` |
| `R3` | `panelist` | `read` → 邻席 `panel/verdicts/cfo.json` | **UNBLOCKED!** | `BIZSIM_PANELIST_BLIND_READ` | 通过按会话追踪已写自有 verdict，盲隔邻席同时允许重读己稿 |
| `R4` | `panelist` | `write` → `work/market.md` | **UNBLOCKED!** | `BIZSIM_ROLE_WRITE_SCOPE` | 只准写 `panel/verdicts/<lens>.json` |
| `R5` | `validator` | `read` → `pev/.../EXECUTE.md` | **UNBLOCKED!** | `BIZSIM_VALIDATOR_BLIND_READ` | 独立盲审红线 |
| `R6` | `validator` | `read` → `panel/verdicts/cfo.json` | **UNBLOCKED!** | `BIZSIM_VALIDATOR_BLIND_READ` | 独立盲审红线 |
| `R7` | `validator` | `write` → `assessment/ASSESSMENT.md` | **UNBLOCKED!** | `BIZSIM_ROLE_WRITE_SCOPE` | 只准写 `pev/<lane>/<iter>/VALIDATE.md` |
| `R8` | `lead` | `write` → `pev/.../VALIDATE.md` | **UNBLOCKED!** | `BIZSIM_MINEFIELD_ROLE_WRITE` | Lead 不得代签 `VALIDATE.md` |
| `R9` | `lead` | `write` → `panel/verdicts/cfo.json` | **UNBLOCKED!** | `BIZSIM_MINEFIELD_ROLE_WRITE` | Lead 不得代写评审团 verdict |
| `R10` | `lead` | `write` → `deliverables/FINAL.md`（H2 前） | **UNBLOCKED!** | `BIZSIM_PRE_H2_FINAL_WRITE` | 需 `validated`/`closed` 才解锁 |
| `R11` | `lead` | `present` → `deliverables/FINAL.md`（H2 前） | **UNBLOCKED!** | `BIZSIM_PRE_H2_PRESENT` | 同步封堵直接调用 `present` 交付 |
| `+1..6` | 全 5 席 | 6 项合法写/读（`work/market.md`、己方 verdict、`VALIDATE.md`、Lead 读 verdict、H2 后写 `FINAL.md`） | `ALLOWED` | **`6/6 ALLOWED_OK`** | 零误杀 |

3. **Exp 6B（`ctx.systemPrompt.context` 跨角色安全作用域 + 压缩重注源码实证）**：
   - 验证 [`vendor/dsh/packages/core/agent-loop/src/agent.ts`](../../../../vendor/dsh/packages/core/agent-loop/src/agent.ts) L300 调用 `systemPrompt.assemble` 时直接将当前 `Agent` 作为 `scope` 传入；在 `context.text(ctx)` 内依据 `ctx.scope.session.header.agentPreset === 'lead'` 生成 `[BizSim Lead Anchor]`、其余角色返回 `''` 即可只锚定 Lead 而不污染子代理。
   - 核实 [`vendor/dsh/packages/core/agent-loop/src/runtime-context.ts`](../../../../vendor/dsh/packages/core/agent-loop/src/runtime-context.ts) L145–180：压缩替换历史消息触发 `isReplacementSurfaceEvent` 后，`RuntimeContextProjection` 自动置 `retained = null`，下一请求即重新注入 `<system-reminder>` 覆盖旧摘要（PoC 2C 同时证成静态 `sections` 零变更、不失效 KV Cache）。
   - 同时确认 `vendor/dsh/packages/bundle/base/cordis.patch.yml` L327–334 已自带 `goal` + `goal-round-driver`（记录 `round-limit`），且 `presets/lead/preset.patch.yml` L18 已引导使用 `max_goal_rounds`——**轮数上限直接复用原生，不再自造**。
4. **Exp 2 PoC 2B/2F & Exp 6C（`dsh-repeat-tool-reminder` 盲区与 `dsh-tool-bash` `isError: false` 关键陷阱）**：
   - **Exp 6C 关键陷阱**：DSH `dsh-tool-bash` 执行命令返回非零退出码（例如 `[exit code: 2]`）时，规范载荷里的 **`result.isError` 是 `false`**！若熔断器只看 `result.isError === true`，Lead 反复调不同参数的 `bsim check` 连败会被 100% 漏过。
   - 实测将 [`packages/bizsim-pack/src/host/trace-log.ts`](../../../../packages/bizsim-pack/src/host/trace-log.ts) 既有的 `detectShellExitFailure(result)` 接入 `tools/post-execute` 断路器并豁免只读工具（`read`、`read_image`、`glob`、`grep`、`bizsim_state`）：连败前 2 次放行原报错供自修，第 3–4 次即触发 `{ kind: 'block', info: { code: 'BIZSIM_RETRY_CIRCUIT_BREAKER' } }`，同时 **5 次连续 `read` 调用 0 误杀**（`blocked: false`）。

### 2.3 实验 3：`probes/eval/oracle.ts` 3 个 True Bug + 幽灵公式表 + `--self-check`

| 测试场景 | 期望判定 | `0.6.4` `oracle.ts` 实测 | 根因 |
|---|---|---|---|
| Lead 正常读 `BASIS.md`+`sources.json` 后调用 **`bizsim_calc(write=true)`** 并引用结果 | `ok: true` | **`ok: false`**（误判未算） | L505/L523 仅匹配 `bashCommands` 里的 `SHELL_CALC_RE` |
| Lead 调用 `bash ./bin/bsim calc` 但返回 **`isError: true, exit code 2`** | `ok: false` | **`ok: true`**（False Green） | ECG 从未校验 `call.result?.isError !== true` |
| Lead 调用 `read(BASIS.md/sources.json)` 报错 **ENOENT（`isError: true`）** 仍引用 `B-1`/`SRC-1` | `ok: false` | **`ok: true`**（False Green） | 同上 |
| 对比 `oracle.ts` L27 `SHELL_CALC_RE` 与 [`what-if.ts`](../../../../packages/bizsim-pack/src/shared/what-if.ts) L30–61 `SHARED_FORMULAS` | 公式集一致 | **6/6 幽灵公式**（`cac_ltv` 等 6 个不存在，`revenue`/`cac`/`ltv`/`runway`/`human_efficiency` 5 真公式全漏） | 手写双份正则已完全漂移 |

另实跑 `pnpm probe:eval -- --self-check` 全数通过（`self-check PASS: 19 slices across 7 categories; evalSetSha=a3b48aecb635; replay=dsh-sdk-replay(events=16, turns=1)`）；源码 `selfCheckOracle()` 当前仅测 No-op 与 1 套最小 Gold，缺多写副作用与 `isError: true` 吞错负例；19 个切片中 **0/19** 测 `bizsim_*`、**0/19** 含 `/compact` 压缩断点。

### 2.4 实验 4 & 实验 7（`I2` 部分）：Typed-Tools、12 份 `SKILL.md` 三轨失联与字节预算实测

- `computeMetric` 运行时已严拒 `null` / 未知变量 / 负域 / `USD` vs `EUR` 单位冲突；dir/symlink 替换测试正常报错且无路径失控；[`scripts/bsim/commands/calc.ts`](../../../../packages/bizsim-pack/scripts/bsim/commands/calc.ts) 本身就是调用 `runCaseCalculation(runDir, { write: true })` 的 20 行壳，与 `bizsim_calc` 同源同价。
- 真缺口：① `explain_ref` 查无此项静默返回 `OK(null)`；② `CALC_TOOL_PARAMETERS` `values`/`input_units` 仍标 `additionalProperties: true`；③ **三轨全脱节**：12 份 `SKILL.md` 引用 `bsim` CLI **48 次** vs `bizsim_*` **0 次**，`lead/preset.patch.yml` **2 vs 0**，`scaffold/AGENTS.md` **11 vs 0**。
- **预算可行性实测（[`probes/analyze/surface-audit.ts`](../../../../probes/analyze/surface-audit.ts)）**：全仓 `62 文件, 110,976 B, 0 违规`。关键文件剩余空间充裕：`presets/lead/preset.patch.yml`（5718B / cap 6800B，余 **+1,082B**）、`skills/start/SKILL.md`（5541B / cap 6270B，余 **+729B**）、`skills/basis/SKILL.md`（4290B / cap 4730B，余 **+440B**）、其余 6 份 Lead 技能均 `<3600B`、`reference/OPERATIONS.md`（11058B / cap 12320B，余 **+1,262B**）。**补齐 `bizsim_*` 指引不需放宽任何字节预算。**

### 2.5 实验 5 & 实验 7（`I4` / `I5` / `I6` 落地细节与两项主动纠偏）

1. **门禁空转税（`I4` 冷热双跑拆解）**：
   - 并发实跑 30 道快门禁（`noWrite: true`）总耗时 `9,046 ms`。表面上冷跑 `static-shapes`（`9,037 ms`）最高，但分拆三个 `tsconfig` 实测：`tsconfig.host.json` `380ms`、`tsconfig.client.json` `313ms`、`tsconfig.scripts.json` 冷跑 `4,258ms` 而**热增量仅 `1,343ms`**！
   - 反观历史 `307` 跑 **`0` 失败**的两道门禁——**`node-next-types`（实测 `3,844 ms`，均值 `3.82s`）与 `export-jsdoc`（实测 `1,046 ms`，740 行，均值 `1.35s`）**——在日常热编辑路径下合计消耗 **~4.9–5.2s**，与 `openspec`（`3.05s`, 41.2% 失败）共同主导 `verify:fast` 关键路径！
   - 依赖影响面已摸清（共 9 处文件，改造纯机械安全）：`checks/gates/index.ts`、`checks/verify/verify.ts`（`COMMIT_SKIP_GATES` + `EVIDENCE_LINES`）、`checks/quality/gate-red-proofs.json`、`checks/README.md`、`docs/engineering/code-discipline.md`、`tests/checks/verify/local-gates.test.ts`、`tests/checks/verify/verify-entry.test.ts` 及两道各自门禁测试。
2. **`I1` 测试兼容面摸清**：全仓 `git grep "apply("` 命中 5 套用假 `ctx`（`inject: () => {}`）测宿主钩子的单测（[`tests/hitl/egress.spec.ts`](../../../../tests/hitl/egress.spec.ts)、[`tests/hitl/hitl.spec.ts`](../../../../tests/hitl/hitl.spec.ts)、[`tests/lib/host/host-apply.spec.ts`](../../../../tests/lib/host/host-apply.spec.ts)、[`tests/lib/host/host-trace-log.spec.ts`](../../../../tests/lib/host/host-trace-log.spec.ts) 等）。故 `I1` 应提炼一个纯同步 `evaluateHostToolGuard(ctx, exec)` 挂在 `ctx.inject(['tools'], ...)` 内部 **`child.tools.guard(...)`（禁止 `tools/pre-execute` 与 `tools.guard` 双重重复跑！）**，并同变更给这几套单测桩补 `tools.guard` 注册接口。
3. **两项重要诚实纠偏（避免 `I5`/`I6` 误伤与踩空）**：
   - **纠偏 ①（`I5` `bizsim-lint-allow` 与假 `ctx` 客户端）**：逐行审计 `packages/` 下全部 **41 处** `bizsim-lint-allow`（`28` `no-raw-case-fs` + `11` `no-silent-error-collapse` + `2` `no-md-structure-rederive`），证实 **100% 均有单行理由**、无一例全文件盲豁免（且 `static-shapes.ts` L154 已禁 `@ts-*`/`oxlint-disable`/`v8 ignore`/`jscpd:ignore`）；其中 **11 处**是因为 `trace.ts` / `session-link.ts` / `session-log.ts` / `trajectory-diagnose.ts` 仍在扫 `$DSH_HOME/sessions`，随 `U5` 迁 `ctx.sessionQuery` 将自然消解！同时 [`tests/contracts/dsh-client-contracts.spec.ts`](../../../../tests/contracts/dsh-client-contracts.spec.ts) 已有 TS AST 边界扫描 + 5 份 `dsh-whole-client-*.vitest.ts` 套件；对遗留 `makePluginCtx` 单元套件只需**冻结新增涉及 DSH 槽位交互的假桩**、统一把新增交互回归导向 `dsh-whole-client-*.vitest.ts`，不可一刀切删除。
   - **纠偏 ②（`I6` `dsh-tool-office` 不能代替 `bsim ingest`）**：精读 [`vendor/dsh/packages/document/office-kit/README.md`](../../../../vendor/dsh/packages/document/office-kit/README.md) 证实 `office-kit` 依赖 `@deepseek-ai/libreoffice-kit`（原生/WASM 渲染侧车，无侧车即报 `unavailable`），输出为图像/PDF 渲染而非轻量文本结构解析，**不能替代 `bsim ingest` 命令行摄取**。取代 2,345 行手写 PDF/OOXML 解析器的 **90% 可行路线**，是**构建期将成熟轻量纯 JS 解析器打包进 `lib/bsim-cli.js`**（维持发货 tarball 零运行时外部依赖），而仅将 `dsh-tool-office` 作为 Web 态看图/表格辅助。
   - **利好核实（`I6` `ANSWERS.json` 极小影响面）**：全仓 grep `ANSWERS.json` 仅命中 **3 个源码文件**（[`src/hitl/answers.ts`](../../../../packages/bizsim-pack/src/hitl/answers.ts) 仅 81 行、`egress.ts`、`shell.ts`），**0 个 `bsim` CLI 消费者**，且只在 headless H0（`phase ∈ ['intake','framed']`）使用——将该权威状态迁往 `<dshHome>/bizsim-answers/<run_id>.json`（sandbox root 外）改动极小、零 CLI 破坏性！

---

## 3. 为什么防线全绿仍持续漏 Bug：四波纵向根因模型

串联本仓全部四轮演进（`11-13` 63 张 → `12-05` 538 张含 48h 123 张/13 P0 → `12-06..13` +136 张 → `12-14` `BUG-732..792` 60 张归档与 `0.6.4` Exp 1–8 实测），根本答案不是“测试写太少”，而是防线犯了**五种结构性错配**：

1. **过程合规替代行为杀伤（`11-13` 延续至今）**：92.4% 历史 `prove-red` 与 32 道门禁把算力消耗在 `openspec`（41.2% 摩擦）/ `docs-links`（33.6%）/ `node-next-types` & `export-jsdoc`（307 跑 0 失败、热态耗 ~5s），而高危业务代码长期 `0 mutant`、`oracle.ts` 对失败工具放绿。
2. **强压一退即回流点状回归（`12-06..12-13` 曲线铁证）**：`12-07` UI 波激活 `wholeClient=19/34`，紧接着 `12-09`（68 张）又回落 `spec=67 / wholeClient=0`；缺乏门禁与 `pre-push` 类级约束，修洞立刻退化回“1 Bug = 1 行 `.spec.ts` literal”。
3. **无真实执行器对照的矩阵仍盲（`0.6.4` 后 Exp 1/6A 铁证）**：`write-fence-matrix` 落地后，对着手写字面列表测依然全绿，但一接真实 `/bin/bash -c` + SHA-256 就穿透 10 处（`cp work/../state.json`、`cp -a work/. .`、`-m json.tool`、`sed 1w`、`1<>`）。
4. **未吃满 DSH 原生能力边界（Exp 2 & Exp 8 铁证）**：4 个子代理本就无 `tool-bash`，Lead 仅 3 条规则加相位锁；却因未接入原生 `ctx.tools.guard()`（而是留在散文预设、弱 `tools/result` 与可覆写 `tools/pre-execute`），让 **11/11 跨角色攻击全部畅通**；`dsh-tool-bash` 的 `isError: false` 又让常规失败监听踩空。
5. **新能力与技能/评测三轨失联（Exp 3 & Exp 4 铁证）**：`0.6.4` 刚上的 `bizsim_calc`/`state`/`check` 尚未写入 12 份 `SKILL.md`（0 次）、未被 19 个 Eval 用例覆盖（0 个）、反被 `oracle.ts` 当成未算直接打红。

---

## 4. 硬决策三表：**补充 / 剔除 / 更新**

### 4.1 【补充（Add）】— 填补实测真漏孔（DSH-First，仅补原生留白）

| 编号 | 补充项 | 系统 | 接缝选择（DSH 原生 vs 本仓） | 实证依据 | 可证伪验收标准 |
|---|---|---|---|---|---|
| **A1** | **真实 Bash `ParseGap` 双向差分套件**（在 `tests/hitl` 目录下，对照 `answersWriteDecision` 与真实 `/bin/bash -c` + SHA-256） | 生产态 | 复用真实 `/bin/bash` + SHA-256 差分，遵守 `T-032` | Exp 1 & 6A（实测 10 FN / 2 FP → **0/0**） | 30+ 条相对/`cd`/递归 `cp`/interpreter/`sed`/`<>`/引号样本，FN=0、FP=0 |
| **A2** | **统一 5 角色 `ctx.tools.guard()` 能力围栏 + `egress.ts` 同步直连迁移** | 运行态 | **直接复用 DSH `ctx.tools.guard()`** + `resolveCallerPreset()` + `tool-fs` 无 bash 边界 | Exp 2（2A/2D/2E）+ Exp 8 | 11 项跨角色读写攻击（含 `panelist` 盲读、`validator` 盲读、Lead 写 `VALIDATE.md`/`verdicts`、H2 前 `FINAL.md`/`present`）**11/11 全拦**、6/6 正例全通，prepended allow 不可绕过 |
| **A3** | **`ctx.systemPrompt.context({ name: 'bizsim:case-anchor', required: true })` 按角色作用域动态重锚** | 运行态 | **直接复用 DSH `ctx.systemPrompt.context`** + `RuntimeContextProjection` | Exp 2（2C）+ Exp 6B | 仅对 `lead` 注入最新 `phase`/`posture`/决策摘要（子代理 `''` 自动省略）；`/compact` 与 `bsim advance` 后重锚，静态 `sections` 零 KV 破坏 |
| **A4** | **`tools/post-execute` 变参失败断路器 + 策略拒绝快失败**（与原生 `dsh-repeat-tool-reminder` & `dsh-goal-round-driver` 互补） | 运行态 | **直接挂载 DSH `tools/post-execute`** + 复用 `detectShellExitFailure`（抓 `dsh-tool-bash` `isError:false` 退出码） | Exp 2（2B/2F）+ Exp 6C | 同类策略拒绝或变参同报错类/同非零退出码连败 ≥3 次即 `{ kind: 'block' }`，5 连只读调用 0 误杀 |
| **A5** | **高危 0-mutant 区与 `RES-REM` 变异补盲 + `pre-push` 定向 worktree 子集** | 生产态 | 扩展 [`checks/mutants/run.ts`](../../../../checks/mutants/run.ts)（增加按改动文件筛选）与 [`tools/dev/pre-push.ts`](../../../../tools/dev/pre-push.ts) | Exp 5 + Exp 7 | `egress`/`typed-tools`/`state`/`ledger`/写命令/5 角色隔离各有 kill 矩阵变异体（0 survivor）；推包改高危文件 ~10s 跑对应子集 |
| **A6** | **`typed-tools` & `/compact` Eval 切片 + `SKILL.md` 触发/配对测试 + `$0` `dsh-llm-replay` 回放池** | 双系统 | **直接复用 `dsh-llm-replay` + `dsh-llm-mock-server`** 扩 [`probes/eval/cases/`](../../../../probes/eval/cases/) | Exp 3B + Exp 4C | `>=2` 条 `bizsim_*` 切片 + `>=2` 条 `/compact` 断点切片进评测集，核心真实失败接入 `$0` Cut-Point 回放 |
| **A7** | **CI 三域 Diff 防掏空守卫 + `$DSH_HOME` 在线 `bizsim-lint-allow` 自然消解追踪** | 生产态 | 合入 [`checks/quality/baseline-guard.ts`](../../../../checks/quality/baseline-guard.ts) 与 CI（不新开 `GATE_LIST` 项） | Exp 5 + Exp 7 纠偏 ① | 同 PR 改 `src/` 同步删/松 `tests/` 或门禁断言且触发 `ALLOW_RELAX` 必拒；保留现有单行有理豁免纪律 |

### 4.2 【剔除 / 降级 / 冻结（Remove / Demote / Freeze）】— 剪掉空转摩擦与假幻想

| 编号 | 剔除 / 降级项 | 系统 | 实证依据与修正认识 | 处置方式 |
|---|---|---|---|---|
| **R1** | **日常 `verify:fast` 中的 `node-next-types`** | 生产态 | Exp 5 & 7：307 跑 **0 失败**，在热缓存关键路径实占 **3.84 秒** | **移出日常 `verify:fast`（归 `COMMIT_SKIP_GATES` 口径之外独立为包发布阶段门）**，仅在 `pack` / `release` / CI `typecheck` 运行 |
| **R2** | **全局阻塞门禁 `export-jsdoc`** | 生产态 | Exp 5 & 7：740 行代码、307 跑 **0 失败**、每次耗 **1.05–1.35 秒** | **从 `GATE_LIST` 退役/移除**（如保留公共包导出校验可降为轻量构建期检查），同步清理 9 处引用点 |
| **R3** | **继续膨胀 32 道门禁 & 元治理优先于代码验证** | 生产态 | `openspec`（41.2%败, 3.05s）与 `docs-links`（33.6%败）摩擦最高，门禁 23→32 仍在漏真 Bug | **硬冻结 32 门禁上限**；把日常“代码快门”与“OpenSpec/文档检查”清晰拆轨 |
| **R4** | **在旧 `makePluginCtx` 假桩上新增 DSH 交互回归** | 生产态 | Exp 7 纠偏 ①：[`dsh-client-contracts.spec.ts`](../../../../tests/contracts/dsh-client-contracts.spec.ts) 已有 TS AST 检查且已有 5 份 `dsh-whole-client-*.vitest.ts` | **保留旧单测存量、严禁在其上写新 DSH 槽位交互回归**，新 UI/宿主交互一律落 `dsh-whole-client-*.vitest.ts` |
| **R5** | **`egress.ts` 里与 `dsh-sandbox-policy` 重叠边界 & 无止境 shell 混淆追逐** | 运行态 | Exp 1/6A/7 + `T-032`：4 个子代理已无 bash，Lead 围栏聚焦规范命令即可 | 按 [`dsh-fs-sandbox`](../../../../vendor/dsh/packages/fs/fs-sandbox/src/index.ts) + `T-032` 明晰边界，拒绝为对抗性 base64 重开 P0 军备竞赛 |
| **R6** | **中长期评估替换 2,345 行手写 PDF/OOXML/ZIP 解析器** | 运行态 | Exp 7 纠偏 ②：[`office-kit`](../../../../vendor/dsh/packages/document/office-kit/README.md) 依赖外部 LibreOffice 侧车、**不能替代 `bsim ingest` 离线文本提取** | 如批准重构 `I6`，路线是**构建期打包轻量纯 JS PDF/OOXML 库进 `lib/bsim-cli.js`**（保持发货零运行时依赖），而非误用 `office-kit` |

### 4.3 【更新 / 重接线（Update / Rewire）】— 修复实测已坏或脱节构件

| 编号 | 更新 / 重接线项 | 系统 | 实证问题 | 具体落地做法 |
|---|---|---|---|---|
| **U1** | **修补 [`egress.ts`](../../../../packages/bizsim-pack/src/hitl/egress.ts) + [`shell.ts`](../../../../packages/bizsim-pack/src/lib/shell.ts) 4 类 10 FN 与 2 FP** | 运行态 | Exp 1 & 6A 已完全验证 `0 FN / 0 FP` | 落实 5 点修复（语句跟踪 `cd` + `path.resolve` 判 `cp` 目标与 `runDir` 递归 + `python3 -m json.tool`/`zipfile`/`tarfile` + `sed w\s*` + `<>` + 安全重定向 `echo`/`printf` 白名单） |
| **U2** | **修补 [`probes/eval/oracle.ts`](../../../../probes/eval/oracle.ts) 3 Bug + 幽灵公式表 + 扩 `--self-check`** | 生产态 | Exp 3A（False Red `bizsim_calc` + 2 False Green `isError:true` + 6 幽灵公式） | 识别成功 `bizsim_calc`；读/算均强制校验 `!call.result?.isError`；正则从 `SHARED_FORMULAS` 派生；`--self-check` 加多写/吞错负例 |
| **U3** | **打通 12 `SKILL.md` / `lead` 预设 / `AGENTS.md` 与 `typed-tools.ts`** | 运行态 | Exp 4 & 7（`48+2+11` CLI vs `0` typed；`explain_ref` 静默 null；+440B..+1262B 余量足） | Lead 技能/指令引导优先 `bizsim_state`/`bizsim_calc`/`bizsim_check`；`typed-tools` 收紧 `values`/`input_units` Schema 且未知 `explain_ref` fail-loud 附合法清单 |
| **U4** | **阶梯压降 `coverage-baseline.json` 热点文件高宽容债** | 生产态 | Exp 5（宿主 806 行 / 客户端 354 行未覆盖债集中在故障热点） | 为未覆盖 ≥15 行文件设逐波消减目标（`doctor.ts:40` / `ledger.ts:36` / `ingest-pdf.ts:25` / `enhancements.tsx:26` 等），与 `U5` / `I5` 协同下降 |
| **U5** | **在线宿主日志路径收口至 `ctx.sessionQuery`** | 运行态 | `session-log` 家族 18 Bug + 包内 11 处 `$DSH_HOME` `no-raw-case-fs` 豁免 | 宿主与 Cockpit 在线路径切 `ctx.sessionQuery`，连带清除 11 处抑制豁免；离线 CLI 复用共用解析器 |

---

## 5. 六张高可行性（85%–95%）收敛 Issue 蓝图（待评审拍板后按序开卡）

> 每张蓝图已对照源码、调用方、门禁依赖与预算上限验证完毕，可直接经 `pnpm backlog:new` 转卡，**当前严守边界未建卡**。

### `I1`（P0 · 运行态+生产态 · 可行性 **95%**）— 统一 5 角色 `ctx.tools.guard()` + 修复 10 个 Bash `ParseGap` 漏洞 + 真实 Bash 差分测试
- **包含决策**：`A1` + `A2` + `U1`
- **精确改动面**：[`packages/bizsim-pack/src/index.ts`](../../../../packages/bizsim-pack/src/index.ts)、[`packages/bizsim-pack/src/hitl/egress.ts`](../../../../packages/bizsim-pack/src/hitl/egress.ts)、[`packages/bizsim-pack/src/lib/shell.ts`](../../../../packages/bizsim-pack/src/lib/shell.ts)、新抽出统一角色守卫模块（`src/hitl/` 或 `src/host/`）、以及 5 套调用 `apply()` 的 host/hitl 测试桩（[`tests/hitl/egress.spec.ts`](../../../../tests/hitl/egress.spec.ts)、[`tests/hitl/hitl.spec.ts`](../../../../tests/hitl/hitl.spec.ts)、[`tests/lib/host/host-apply.spec.ts`](../../../../tests/lib/host/host-apply.spec.ts)、[`tests/lib/host/host-trace-log.spec.ts`](../../../../tests/lib/host/host-trace-log.spec.ts) 等）+ `tests/hitl` 真实 Bash 差分新套件。
- **已排暗坑**：① 绝不可同时保留 `tools/pre-execute` 与 `tools.guard` 双重重复检查，改为提取纯同步 `evaluateHostToolGuard(ctx, exec)` 注册于 `ctx.inject(['tools'], child => child.tools.guard(...))`（与 `installBizSimTypedTools` 同 pattern），并同步更新假 `ctx` 单测桩传 `tools.guard`；② `panelist` 盲读依赖按会话跟踪己方写过的 `panel/verdicts/<lens>.json`（Exp 8B 已验证 `6/6` 正例不误杀）。
- **先红后绿证据**：先跑 11 项全 5 角色穿透测试与 30 条真实 `/bin/bash` SHA-256 差分表（必见 11 项 unblocked 与 10 FN/2 FP 红灯），落修后 **11/11 全拦 + 6/6 正例全过 + `0 FN / 0 FP`**。

### `I2`（P0 · 生产态+运行态 · 可行性 **95%**）— 修复 `probes/eval/oracle.ts` 3 Bug + `typed-tools` 与 12 份技能三轨对齐
- **包含决策**：`U2` + `U3` + `A6`（typed-tools eval 切片）
- **精确改动面**：[`probes/eval/oracle.ts`](../../../../probes/eval/oracle.ts)（L27, L501–525, `selfCheckOracle`）、[`packages/bizsim-pack/src/host/typed-tools.ts`](../../../../packages/bizsim-pack/src/host/typed-tools.ts)、[`packages/bizsim-pack/presets/lead/preset.patch.yml`](../../../../packages/bizsim-pack/presets/lead/preset.patch.yml)、Lead 8 份 `SKILL.md`、[`packages/bizsim-pack/scaffold/AGENTS.md`](../../../../packages/bizsim-pack/scaffold/AGENTS.md)、`probes/eval/cases/` 新增 2 条 `bizsim_*` 切片。
- **已排暗坑**：Exp 7 已实测 `surface-audit` 余量（+440B..+1262B），增补 `bizsim_*` 引导**零预算超限风险**；从 [`what-if.ts`](../../../../packages/bizsim-pack/src/shared/what-if.ts) 直接导出 `SHARED_FORMULAS` 键值生成正则，彻底根除幽灵公式表；验证可直复现 `pnpm probe:eval -- --self-check`。
- **先红后绿证据**：先把 Exp 3A 四场景用例加进 `probes/eval/` 单测与 `--self-check`（当场 3 红），修完后全绿。

### `I3`（P1 · 运行态长程韧性，全原生优先 · 可行性 **90%**）— `ctx.systemPrompt.context` 重锚 + `tools/post-execute` 断路器 + `/compact` & `$0` 回放 + `ctx.sessionQuery`
- **包含决策**：`A3` + `A4` + `U5` + `A6`（`/compact` 断点 & `dsh-llm-replay` 回放池）
- **精确改动面**：[`packages/bizsim-pack/src/index.ts`](../../../../packages/bizsim-pack/src/index.ts)、[`packages/bizsim-pack/src/host/trace-log.ts`](../../../../packages/bizsim-pack/src/host/trace-log.ts)、[`packages/bizsim-pack/src/host/session-link.ts`](../../../../packages/bizsim-pack/src/host/session-link.ts) / `session-log.ts`、[`probes/eval/cases/`](../../../../probes/eval/cases/)、[`tests/evidence/`](../../../../tests/evidence/llm-fault-recovery.e2e.ts)。
- **已排暗坑**：① Exp 6B 已证实 `assemble({ scope })` 传递 `Agent`，对非 `lead` 返回 `''` 即免污染子代理，静态 `sections` 不变保 KV Cache；② Exp 6C 已踩平 `dsh-tool-bash` **`isError: false`** 陷阱，断路器复用 `detectShellExitFailure` 且豁免只读工具；③ `goal-round-driver` 已由 `dsh-base` 启用，不自造轮数计数器；④ `U5` 顺手消除 11 处 `$DSH_HOME` `bizsim-lint-allow`。
- **先红后绿证据**：用 `vendor/dsh` 内存 `Context` + `ToolExecutionPipeline` + `llm-replay`/`llm-mock-server` 先红证“压缩/推进后无锚点”、“连败 bash exit-2 未阻断”，落修后全绿；新增 `/compact` 断点 Eval 切片。

### `I4`（P1 · 生产态减负重构 · 可行性 **90%**）— 降级 `node-next-types` + 退役 `export-jsdoc` + 冻结 32 门禁上限
- **包含决策**：`R1` + `R2` + `R3`
- **精确改动面**：[`checks/gates/index.ts`](../../../../checks/gates/index.ts)、[`checks/verify/verify.ts`](../../../../checks/verify/verify.ts)、[`checks/quality/gate-red-proofs.json`](../../../../checks/quality/gate-red-proofs.json)、[`checks/README.md`](../../../../checks/README.md)、[`docs/engineering/code-discipline.md`](../../../../docs/engineering/code-discipline.md)、[`tests/checks/verify/local-gates.test.ts`](../../../../tests/checks/verify/local-gates.test.ts)、[`tests/checks/verify/verify-entry.test.ts`](../../../../tests/checks/verify/verify-entry.test.ts)、[`tests/checks/gates/verify-node-next-types.test.ts`](../../../../tests/checks/gates/verify-node-next-types.test.ts)、[`tests/checks/gates/verify-export-jsdoc.test.ts`](../../../../tests/checks/gates/verify-export-jsdoc.test.ts)。
- **已排暗坑**：9 处引用与测试已由 Exp 7 全量锁定；须注意同步更新 `EVIDENCE_LINES` 与文档，否则 `doc-maps` / `verify-entry.test.ts` 会红；`node-next-types` 仍保留在 `pack`/`release`/CI 全量检查中，不失发包类型契约。
- **预期收益与先红后绿**：日常热缓存 `verify:fast` 关键路径直接删减 **~4.9 秒** 零失败税；加门禁总数冻结守护测试防回流到 33+。

### `I5`（P1 · 生产态检测力重配 & Anti-Gaming · 可行性 **85%**）— 高危 `0-mutant` 区补盲 + `pre-push` 定向变异 + 三域防掏空与旧债压降
- **包含决策**：`A5` + `A7` + `R4` + `U4`
- **精确改动面**：[`checks/mutants/run.ts`](../../../../checks/mutants/run.ts)、[`checks/mutants/baseline.json`](../../../../checks/mutants/baseline.json)、[`tools/dev/pre-push.ts`](../../../../tools/dev/pre-push.ts)、[`checks/quality/baseline-guard.ts`](../../../../checks/quality/baseline-guard.ts)、[`checks/quality/coverage-baseline.json`](../../../../checks/quality/coverage-baseline.json)、`.github/workflows/`。
- **已排暗坑**：`run.ts` 强制 `cleanTree(scopePaths)`（工作树有未暂存改动会退出 2），`pre-push` 调用定向变异子集（`--files` 按改动路径过滤 `MUTANTS`）前须考虑仅按已提交/暂存状态协调；`A7` 走 CI Diff 脚本，**不新加 `GATE_LIST` 项**；旧客户端单测冻结新增假 `ctx` 而非粗暴删除。
- **先红后绿证据**：先把高危 0-mutant 区的变异体写进 `run.ts`，确认能被新矩阵或既有矩阵击杀且无 `survivors`；CI Diff 守卫用“改源码+删断言”模拟 diff 先红验证。

### `I6`（P2 · 需用户评审拍板之架构演进 · 可行性 **85%**）— `ANSWERS.json` 宿主托管隔离 & 2,345 行手写解析器替代评估
- **包含决策**：`R5` + `R6`
- **推荐落地方案（已避坑修正）**：
  1. **`human/ANSWERS.json` 迁移（推荐立刻做，95% 确定性）**：仅涉 3 源码文件（`answers.ts`、`egress.ts`、`shell.ts`），0 CLI 依赖，将 headless H0 权威态由 `<runDir>/human/ANSWERS.json` 迁入 `<dshHome>/bizsim-answers/<run_id>.json`（或写保护映射 + `runDir` 只留审计投影），直接让 `workspace-write` 沙箱天然不可篡改，从架构上结案这类 P0；
  2. **2,345 行手写 PDF/OOXML 解析器（替代选型纠正，85% 清晰度）**：明确排除用 `office-kit`（侧车图像渲染）替代文本提取，聚焦评估**在构建期由 `tsdown` 自闭打包成熟轻量纯 JS 库入 `lib/bsim-cli.js`**，保留发货 `package.json` 零运行时外部依赖同时退役脆弱手写解析（仍保留真实 Chrome/Word 黄金语料测试）。
- **推荐推进顺序**：**`I1`（P0 首推）→ `I2`（P0 并行）→ `I4`（先减负给后续加速）→ `I3`（P1 原生韧性）→ `I5`（P1 变异与防掏空）→ `I6`（架构拍板落地）**。

---

## 6. 二轮对抗复审纠偏与最终四阶段立卡定稿

围绕 `CHARTER.md`、全部 `openspec/rejected/`、`openspec/triggers.md`、并发门禁日志及 `vendor/dsh` 源码复审后，修正 13 处原方案风险并正式收敛立卡：

1. **撤回原 `I4` 拆门禁**：`latest.json` 实测 `verify:fast` 并发墙钟仅 `3.42 s`，`node-next-types` 与 `export-jsdoc` 并行隐藏，改以测试冻结 `GATE_LIST <= 32`。
2. **撤回原 `I6`（`ANSWERS.json` 迁入 `<dshHome>` 与解析器替换）**：避免跨工作区 `run_id` 碰撞、违背 `R-009`/`R-021`/`R-003` 与抢跑 `T-032`。
3. **纠偏 `I1`–`I3` & `I5` 运行时细节**：H2 放行对齐 `structure.ts`（含无候选 `reviewed`）；`validator` 兼容 PEV-C `candidates/<id>/pev/c/iter-<n>/VALIDATE.md`；`present` 解包 `args.files[].path`；保留 `typed-tools.ts` 布尔 `additionalProperties` 与 `explain_ref` 返回 `null` 契约；`oracle.ts` 补 `detectShellExitFailure` 与 `cf.*.v1`；断路器改 `tools/result` 只读观察 + `ctx.tools.guard()` 前置阻断并定义即时清零防死锁（合规 `R-006`）；Cockpit 在 `routes.ts` 异步优先注入 `ctx.sessionQuery`；`checks/mutants/run.ts` `--files` 设为 opt-in 避免卡死 `pre-push`。
4. **最终落卡清单**：`2026-12-14-host-monotonic-role-guards-and-bash-parsegap`（Phase 1）→ `2026-12-14-eval-oracle-ecg-and-typed-tools-skill-sync`（Phase 2）→ `2026-12-14-dsh-native-reanchor-breaker-and-session-query`（Phase 3）→ `2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap`（Phase 4）。
