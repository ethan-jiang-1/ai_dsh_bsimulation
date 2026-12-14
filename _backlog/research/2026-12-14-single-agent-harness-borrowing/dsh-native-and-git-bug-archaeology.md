---
topic: single-agent-harness-borrowing
intent: 盘点 vendor/dsh 原生组件/钩子/测试设施在本仓的复用与闲置现状，并考古 Git 历史 781 条归档缺陷的波次与结构性根因，为生产态与运行态的 DSH-First 借鉴提供事实底座
---

# `vendor/dsh` 原生能力盘点 & Git 历史 781 条漏网 Bug 考古

> 本文是 [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) 的双底座实证支撑材料；配套的零篡改实盘实验日志与「补充/剔除/更新」硬决策见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md)：
> - **上篇** 回答「在不动 `vendor/dsh` 哪怕 1 个字节的前提下，DSH 原生究竟已经给了多少高质量元件、我们用上了多少、又把哪些白白闲置或另起炉灶了？」
> - **下篇** 回答「结合 `11-13`、`12-05`、`12-14` 四波 Git 缺陷考古与近期 `verify` 运行日志，为什么门禁全绿、92.4% 过 `prove-red` 时，仍然一波波漏出同类缺陷？」

---

## 上篇：`vendor/dsh` 原生能力深挖——已用 / 闲置未用满 / 原生有意留白

本仓宪章 [`CHARTER.md`](../../../CHARTER.md) 与 `openspec/rejected/`（如 `R-054`）明确确立了 **DSH-First** 原则：`vendor/dsh` 是不可修改的只读宿主权威；任何运行态与测试态增强，必须先查 `vendor/dsh` 原生提供了什么，只有当框架有意留白或无法直达业务不变量时，才由 `packages/bizsim-pack` 轻量补齐。

对照 `vendor/dsh/AGENTS.md` 与 `vendor/dsh/packages/README.md`，与本项目生产态、运行态质量强相关的 **11 组原生能力**（含 Exp 2 实测结果）如下：

| DSH 原生能力族 | DSH 原生真实提供的能力（源码 & Exp 2 实证） | 本仓复用现状 | DSH 原生明确留白 / 边界 | DSH-First 借鉴结论 |
|---|---|---|---|---|
| **1. 工具管道与单调硬守卫**<br>`vendor/dsh/packages/core/tools/README.md`<br>`contracts.ts` · `pipeline.ts` | 5 段管道：`tools/pre-execute`（可重排）→ **`ctx.tools.guard(fn)`（`pipeline.ts` L214 同步单调执行：传深冻结 `exec.arguments`/`exec.agent`/`exec.parent`，前插 `allow` 亦不可覆盖，PoC 2A 实证）** → `tools/execute` → `tools/post-execute` → `tools/result`。另配 `{ when }` 与 `restrict()` | `typed-tools.ts`（L597–614）已给 3 个工具用上 `{ when }` + `tools.guard()`；**但 [`index.ts`](../../../packages/bizsim-pack/src/index.ts) L397 把 `egress.ts` 挂在可被覆写的 `tools/pre-execute`，且 Exp 8 实测全 5 角色 11 项越权攻击在 `0.6.4` 全部放行** | 4 个子代理均不挂 `tool-bash`（`panelist`/`validator` 仅 `tool-fs`+`tool-skill`）；DSH 不懂业务文件所有权与盲审约束 | **直接用 `ctx.tools.guard()` 实现 45 行统一 5 角色守卫**（Exp 8 已证成 11/11 全拦 + 6/6 正例全通，并同步调整 5 套测试桩）；H2 前 `present` 用同口径封堵 |
| **2. 循环卫生与超时守卫**<br>`vendor/dsh/packages/guard/README.md`<br>`vendor/dsh/packages/guard/repeat-tool-reminder/README.md` | `dsh-base` 默认启用 `@deepseek-ai/dsh-repeat-tool-reminder`（按精确 `(toolName, args)` `[3, 5, 8]` 注入劝告）与 `@deepseek-ai/dsh-timeout-policy` | 未禁用；但无主动熔断。**PoC 2B 实测**：精确同参第 3 次得劝告；微调参数连败 5 次 **`extraCtx=0`**；**Exp 6C 实测**：`dsh-tool-bash` 失败（exit 2）时 **`result.isError=false`** | `repeat-tool-reminder` 明言：**只劝告不否决、只识精确同参** | **禁止重造精确提醒与超时**；在 `tools/post-execute` 用 `detectShellExitFailure` + 错类计数补 15 行（Exp 6C 已证成第 3 次 `{ kind: 'block' }` 且 5 连 `read` 0 误杀） |
| **3. 进程/文件沙箱与读前观察**<br>`vendor/dsh/packages/sandbox/sandbox-policy/README.md`<br>[`fs-sandbox/src/index.ts`](../../../vendor/dsh/packages/fs/fs-sandbox/src/index.ts) | `dsh-sandbox-local` + `dsh-sandbox-policy`（统一目录围栏）+ **`dsh-fs-sandbox`（L1–24 明文：仅按 workspace root 拦截写、全部读直通，不支持同目录单文件角色隔离）** + `fs-observation-policy`（默认关） | `trace-log.ts` 识别 sandbox 拒绝；Exp 1 & 6A 实测 `egress.ts` 对真实 bash 仍漏 `cp ../`、`cp -a`、`-m json.tool`、`sed 1w`、`1<>` 共 **10 FN / 2 FP** | OS 沙箱只卡根目录、放行同目录文件与全部读操作 | **遵循 `T-032` 分工**：目录级交原生沙箱，同 case 权限交 `egress.ts` + `tools.guard()`（Exp 6A 原型已达 `0 FN / 0 FP`）；HEADLESS `ANSWERS.json` 可迁宿主目录彻底借 OS 边界隔离 |
| **4. 压缩、目标驱动与 Runtime-Context 自动重锚**<br>`vendor/dsh/packages/compaction/compaction/README.md`<br>`agent-loop/src/{agent,runtime-context}.ts`<br>`vendor/dsh/packages/goal/goal-round-driver/README.md` | `dsh-base` 已默认启 `compaction-basic`、`tool-result-pruner`、`goal` + **`goal-round-driver`**（`maxGoalRounds`）；`agent.ts` L300 传当前 `Agent` 给 `systemPrompt.assemble({ scope })`，压缩触发 `isReplacementSurfaceEvent` 后 `RuntimeContextProjection` 自动置空重注 | `agent-instructions` 文档明言不跟 bash 内 `bsim` 改 `CURRENT.md`；`presets/lead` 已写 `max_goal_rounds`；尚未使用 `ctx.systemPrompt.context` | DSH 不知道 BizSim `CURRENT.md`/`state.json` 何时被 `bsim` 推进 | **零黑科技直吃 `ctx.systemPrompt.context('bizsim:case-anchor')`**（Exp 6B 已证仅对 `lead` 产出、子代理 `''` 自动跳过、静态前缀 0 改动）；轮数直接复用已挂载的 `goal-round-driver` |
| **5. AgentLoop 容错与中断恢复**<br>`vendor/dsh/packages/core/agent-loop/README.md` | `dsh-agent-loop` 在中止/异常关闭前会为未完成工具调用自动写入 **`TOOL_OUTCOME_UNKNOWN` / `TOOL_NOT_STARTED` / `ABORTED_BEFORE_DISPATCH`**（绝不盲目重跑不确定写操作）；由 `dsh-llm-retry` 负责模型传输重试，避免黑名单异常写放大 | 已经原生受益；`tests/evidence/replay-hang-interrupt.e2e.ts` 验证了 `session/cancel` 中断收敛 | 不负责工具业务返回值真伪（如 `web_fetch` 截断/部分载荷 `200 OK`）与跨命令状态原子性 | 传输与工具中止恢复信任原生 `dsh-agent-loop`；本仓聚焦 `bsim` 事务提交原子性、`typed-tools` 严格返回协议与外源验证优先 |
| **6. 原生会话查询与谱系**<br>`vendor/dsh/packages/session-query/README.md`<br>`vendor/dsh/packages/bundle/base/cordis.patch.yml` | `dsh-base` 默认已挂载 **`ctx.sessionQuery`**（`dsh-session-query-sqlite` 在 `openAt: never` 模式下不打开 SQLite 即可提供精确日志读、标题与子代理谱系 `lineage` 追踪，不受压缩遮蔽）+ `/export` 导出 | `packages/bizsim-pack/src/lib/session-log.ts` 与 `src/lib/trajectory-diagnose.ts` 自研扫描 `.jsonl` 与 `/export` zip，历史上已产生 `bounded-session-scan` (11) + `session-trace-contract` (7) = **18 个 bug** | `ctx.sessionQuery` 是运行时宿主服务，独立离线 CLI（脱离 `dsh` 启动进程检查某目录）仍需直接读盘上文件 | 宿主在线路径（host/cockpit）优先收口至 `ctx.sessionQuery`（对齐 `R-022` Reopen 条件）；离线读取严格复用上游格式常量与归档适配器，不再复制目录扫描逻辑 |
| **7. 原生技能目录与子代理底座**<br>`vendor/dsh/packages/skill/tool-skill/README.md`<br>`vendor/dsh/packages/subagent/tool-subagent/README.md`<br>`vendor/dsh/packages/deliverables/README.md` | `tool-skill`（digest 增量目录 + `/name` 手势 + `disable-model-invocation`）；`tool-subagent`（独立 `agentPreset` + `maxDepth: 1` + 自动 completion notice）；`tool-present`（显式交付物声明） | 已用齐 `tool-subagent` 四角色、`bundledSkillDir` 隔离技能根、`tool-present` 交付；但 `tool-present` 始终对 Lead 可见 | `tool-skill` 不检验 12 份技能间的描述冲突或回归退化；`tool-subagent` 回传自由文本，不校验跨文件数字一致 | 生产态补 `SKILL.md` 静态预检 + 触发/配对回归；运行态用 `{ when }`/`tools.guard()` 在 H2 前锁定 `present` 并规范子代理回传信封 |
| **8. 原生 `$0` 测试与混沌工具链（8 包）**<br>`vendor/dsh/packages/test-support/README.md`<br>`llm-replay/README.md` / `llm-mock-server/README.md` | DSH 自带完整 8 件套：`session-snapshot`（含固定点脱敏）、`llm-replay`（含 `childFiles`、`replay.override.json`、`assertConsumed()`、`{{fromRequest:<regex>}}`）、`llm-mock-server`（20+ 种确定性流故障 + seeded `random`）、`agent-loop-testkit`、`tool-testkit`、`client-runtime`、`remote-mock`、`loader-smoke` | 已接入其中 6 件，**但重放与混沌端极度欠饱和**：`llm-replay` 仅少量用例（`probes/eval/run.ts`、`replay-hang-interrupt.e2e.ts`、`subagent-replay.e2e.ts`）；`llm-mock-server` 仅 2 条传输恢复用例（`llm-fault-recovery.e2e.ts`） | 原生 `llm-replay` 侧重录制会话与注入 `throw/hang`；在 **LLM 决策边界切口（Cut-Point）回放实运行 CLI 故障**、`ParseGap` 跨解析矩阵需本仓自建用例集喂入 | **把已有 DSH `test-support` 吃透而不是再买 `promptfoo`/`deepeval`**：用 `llm-replay` 承接 `$0` Cut-Point 线上失败回流，用 `llm-mock-server` 压测 BizSim 全流程混沌与熔断，用 `tool-testkit` 跑 `ParseGap` 差分 |
| **9. 条件可见性与提示组装**<br>`vendor/dsh/packages/core/tools/README.md`<br>`vendor/dsh/packages/core/agent-loop/README.md` | `register(def, { when })` 每步仅评估一次（失败即 `TOOL_ACTIVATION_FAILED`，不静默放行），条件为假时在 schema、PTC 绑定与执行三端同时隐藏 | 仅用于 `bizsim_calc` / `bizsim_state` / `bizsim_check` 三件套的 `isLeadActiveCase` 门控 | 原生不会根据 BizSim 的 `phase` 或 `sources.json` `restricted` 态势自动隐藏 `present` / `web_fetch` | 对本仓自有工具及组合策略扩大 `{ when }` / `restrict` 阶段撤权应用，把“不应调用”变为“模型看不见也调不到” |
| **10. 文档渲染与格式转换工具**<br>[`vendor/dsh/packages/document/tool-office/README.md`](../../../vendor/dsh/packages/document/tool-office/README.md)<br>[`office-kit/README.md`](../../../vendor/dsh/packages/document/office-kit/README.md) | `@deepseek-ai/dsh-tool-office` + `office-kit`（依赖 `@deepseek-ai/libreoffice-kit` 原生/WASM 侧车）提供 `office_render`（PNG 页图）、`office_convert`、`office_recalculate` | 完全闲置未借力；`packages/bizsim-pack` 自写了 2,345 行零依赖 PDF/OOXML/ZIP 解析器（曾 48h 爆发 19 Bug，至今 `ingest-pdf` 仍允 25 未覆盖行） | **Exp 7 纠偏确认**：`office-kit` 无侧车即报 `unavailable` 且核心产出为视觉图/PDF，**不能替代 `bsim ingest` 离线文本提取** | **只作 Web 视觉辅助，不误替代 CLI 摄取**；若批准退役 2,345 行手写解析器（`I6`），正确路线是构建期把轻量纯 JS 库打包进 `lib/bsim-cli.js` |
| **11. 实验/演进能力（谨慎观察）**<br>`vendor/dsh/packages/extensions/` / `workflow/` | `extensions` 支持模型运行期自改挂载；`workflow` / `team` 支持复杂共享看板协作 | 本仓 bundle (`cordis.patch.yml`) 有意关闭 `ui-agent-team`、`ui-workflow-run`、`ui-cordis`，守住单写者 Lead + `L2` 隔离边界 | 若开启将破坏 `R-014`、`R-019`、`packages/bizsim-pack/README.md` 边界 | **明确不用**：这几项原生包属于多写者 `L4` / 自修改演进区，恰恰构成 [`openspec/rejected/`](../../../openspec/rejected/README.md) 边界之外的克制面 |

---

## 下篇：Git 历史 781 条漏网 Bug 考古——为什么门禁全绿、92.4% 过 `prove-red`，仍漏了近八百个 Bug？

为了避免“拍脑袋借工具”，我们直接用仓库真实计量探针 `node probes/analyze/escape-rate.ts --days 365 --families` 与 `git log --grep='BUG-'` 审计全历史提交（截至 2026-12-14 共 2,649 次提交，其中 899 次提交带 `BUG-` 标签，覆盖 `2026-10-25` 至 `2026-12-14`，归档缺陷台账总计 **781 条**；另有同日探索波次延伸至 `BUG-792`）。

### 一、全历史缺陷量化画像（实测统计）

| 观测维度 | 实测数据（`escape-rate.ts --days 365`） | 异常信号诊断 |
|---|---|---|
| **总规模与严重度** | 归档 **781**（当前活卡 `0`），**P0 = 39、P1 = 378（P0+P1 占 53.4%）**、P2 = 364 | 过半历史缺陷为阻塞/高危，不是边缘文案小瑕疵 |
| **流程归因合规律** | `本该红的检查` **756/781 (96.8%)**；`永久回归` **756/781 (96.8%)**；`prove-red/mutant` **722/781 (92.4%)** | **流程合规律极高**——几乎每张卡都写了“本该红的检查”并补了先红后绿证据 |
| **回归落点车道（Lane）** | `spec` = **528 (67.6%)** · `e2e` = 131 (16.8%) · `checks` = 67 (8.6%) · `wholeClient` = 29 (3.7%) · `entry` = 1 (0.1%) · **`mutant` = 0 (0.0%)** · `untagged` = 25 | **近七成修完只进点状 `.spec.ts`，变异车道关联度为 0**；整套真实入口（`entry`）长期几乎空白 |
| **逃逸防线分布（Barrier）** | `client-and-host-ui` **218 (27.9%)** · `gates-and-contracts` **152 (19.5%)** · `test-blindspot-other` **135 (17.3%)** · `containment-and-fs` **113 (14.5%)** · `cli-and-e2e` **82 (10.5%)** · `host-state-and-concurrency` **56 (7.2%)** · `unattributed` 25 | 缺陷高度集中在**跨端投影不一致（UI/Cockpit）、门禁/文法绕过、路径包含与隔离、并发状态/事务原子性**四大接缝 |
| **家族映射完整度** | `mapped` = **282 (36.1%)**，**`unmapped` = 499 (63.9%)** | 超过六成历史 Bug 未纳管进 `probes/analyze/defect-families.json`，同族二次复发缺乏自动告警 |

从全史时间线与四轮归档复盘（`11-13` → `12-05` → `escape-stats.json` `12-06..13` → `_backlog/_archive/bugs/` `BUG-732..792` 与本次 `0.6.4` Exp 1–5）来看，这些 Bug 呈**四波高密度演进**：
1. **`11-13` 波次（`why-bugs-escape`，前 63 张卡，`2026-10-25..11-13`）**：揭露“文件打勾与自造 hook 替代真行为、诚实写‘未运行’却零阻塞”；其后转向表格驱动文法与元治理加固（`11-14..25` 仅 CLI/文法波次零 P0）。
2. **`12-05` 波次（`post-ux-escape-autopsy`，UI/UX+解析+安全 48h 爆发 123 张、占全部早期 13 P0）**：假 `ctx` 客户端单测自证、`ingest-pdf` 108 未覆盖行绕过 `baseline-guard`、open-bash 正则 P0 打地鼠、元治理占比达 17/23 门禁与 `family: none` 失活。
3. **`12-06..12-13` 修复与退回波次（`escape-stats.json` 实测 +136 张）**：`12-06`（13）、`12-07`（34，激活 `wholeClient` 19/34）、`12-09`（68，几乎全落回点状 `spec` `67/68`、`wholeClient=0`）、`12-10..11`（9）、`12-13`（12，含 **5 个 P0** 集中在 `typed-tools` 与 `cashflow`）。说明强压一松，防御重心立刻弹回窄点 `.spec.ts`。
4. **`12-13..12-14` 及 `0.6.4` 后实测（`_backlog/_archive/bugs/` `60` 张 `BUG-732..792`：P0=15, P1=28, P2=17，含 `W4 548-749` 17 张 100% P0/P1 与 `W5 750+` 43 张 + Exp 1–8 实测）**：即便 `0.6.4` 补上了 `write-fence-matrix.spec.ts`、`transaction-matrix.spec.ts` 与 `BUG-781..792` 原子性修复，**Exp 1–8 仍在活码上实抓出 10 条真实 `/bin/bash` `ParseGap` 逃逸、全 5 角色 11/11 越权穿透、3 个 `oracle.ts` Bug 及 `0/12` `SKILL.md` 三轨失联**。

---

### 二、六条结构性根因（为什么越补越绿、同族依然一再复发？）

结合 [`../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 的切片解剖，放大到 781 条全史视域，共有 **6 条结构性原因**：

#### 根因 1：「按卡点修 + 手写字面预期」替代了「真实执行器对照与完整机制空间」
- 历史 96.8% 修复写了 `永久回归`，67.6% 落在 `.spec.ts`；结果跨三轮连爆 **`case-writer-lock` → `lifecycle-transaction` → `command-commit-atomicity`** 与 **`host-write-egress-fence` → `governed-write-authority`**。
- 即便 `0.6.4` 已落地 [`tests/hitl/write-fence-matrix.spec.ts`](../../../tests/hitl/write-fence-matrix.spec.ts) 与 [`tests/lib/run/transaction-matrix.spec.ts`](../../../tests/lib/run/transaction-matrix.spec.ts)，**Exp 1 & 6A 实测仍证明**：只测试手写字符数组、不对真实 `/bin/bash -c` 做 SHA-256 差分，依然漏掉 `cp work/../state.json`、`cd work && cp forged.json ../state.json`、`cp -a work/. .`、`python3 -m json.tool ...`、`sed -n '1wstate.json'`、`1<> state.json` 这 10 条实打实可改盘的命令（修补原型已证 `0 FN / 0 FP`）。

#### 根因 2：在 DSH 原生能力旁边自建“第二事实源 / 平行解析器”
- **会话读取**：绕过 DSH 原生 `ctx.sessionQuery` 自己扫描会话目录与解析 JSONL，直接导致 `bounded-session-scan` (11) + `session-trace-contract` (7) = **18 条 bug**；
- **执行拦截**：仅把读写约束写在 `egress.ts` Shell 正则与 `preset.patch.yml` 散文里，而非结合 `dsh-sandbox-policy` 与单调 `ctx.tools.guard()`，直接制造了 `containment-and-fs`（113 条）中的高危主力；
- **产物文法**：每个读者（gate、cockpit projection、migrate）对同一份 Markdown/JSON 做第二份独立推导，测试只喂 writer 的合法规范形状（Canonical），于是合法变体一出现立刻失配（`BUG-757/758/764/770`）。

#### 根因 3：62 个变异体严重偏斜，高危接缝与权限约束长期处于“零杀伤力盲检”状态
- 统计 `checks/mutants/run.ts` 全部 **62 个变异体**的分布：
  - `document.ts` **8** 个、`document-only.ts` **6** 个、`write.ts` **4** 个、`paths.ts` **3** 个、`case-ops.ts` **3** 个、`routes.ts` **3** 个；
  - 而高频出事的围栏与运行面：**`egress.ts` 仅 1 个**、`typed-tools.ts` **0 个**、`scripts/bsim/commands/*` 除 `doctor.ts` 外 **0 个**、`presets/*` 权限与角色隔离约束（对应 `RE-31` 的 `RES-REM`）**0 个**。
- 当新增数百行高危代码而 `mutants/run.ts` 不跟随扩编时，覆盖率门槛只能证明“那几行执行过”，绝不证明“删掉那句拦截/改反那个判断时测试一定会红”。

#### 根因 4：近 64% 历史缺陷未映射家族台账，“同类复发自动升格”机制缺位
- `probes/analyze/defect-families.json` 在 `BUG-424` 之后已覆盖不完整（`mapped=282` vs `unmapped=499`）。即使最近几周新增了若干家族分组，仓库仍缺少一条可执行的工程约束：**“同一个缺陷族/同一失效机制一旦出现第 2–3 张 Bug 卡，禁止再只加单条字面测试，必须升格为类级矩阵、PBT、差分 Oracle 或变异体。”**

#### 根因 5：未吃满 DSH 原生 `$0` 测试底座，复杂故障只能在 L4 探索日集中撞出来
- `vendor/dsh/packages/test-support/` 已提供了 `dsh-llm-replay`、`dsh-llm-mock-server`、`dsh-session-snapshot` 与 `client-runtime`，但实际回归里 `entry = 1 (0.1%)`、`wholeClient = 29 (3.7%)`。真实多步故障、压缩断崖、工具吞错或截断回复在日常 PR 阶段根本没有压到，只能等到每隔数日一次的大规模探索性 E2E（12-02、12-07、12-14）一次性引爆 30～140 次缺陷修复。

#### 根因 6：典型的「对象平移（Object Substitution）」与 32 道门禁的空转偏斜
- **92.4% 的历史 `prove-red` 率**与 **32 道门禁全绿**，验证的主要是“卡片字段完备、旧字面例不回退”；Exp 5 & 7 对数百次历史 `verify` 报告日志及热缓存分段实测进一步显示：
  - 门禁从 12-05 的 23 道反升至 32 道，`openspec`（3.05s, 41.2% 失败）与 `docs-links`（33.6% 失败）制造了最高日常排障摩擦；
  - 在 `tsconfig.scripts.json` 热增量（`1.34s`）工作态下，`node-next-types`（实测 `3.84s`, `307` 跑 **0 失败**）与 `export-jsdoc`（`1.05–1.35s`, `307` 跑 **0 失败**）每轮快验消耗 ~4.9–5.2s 却零捕获；
  - 反观真实核心区——真实 bash 后 10 个实破、`oracle.ts` 3 个真 Bug、全 5 角色 11/11 越权穿透与 0/12 `SKILL.md` 三轨失联——上述 32 道全绿门禁**一道都没看见**。
- 因此下轮行动必须是**「先剔除/降级低效税，再把验证算力钉回真实运行与执行差分接缝」**（完整清单见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md) §4–§5）。

---

### 三、从原生盘点与 781 Bug 考古直接导出的 4 条借鉴铁律

1. **铁律 ①（DSH-First 优先挖潜）**：凡 `vendor/dsh` 已有正式组件/钩子的领域（`ctx.tools.guard()`、`{ when }`、`ctx.systemPrompt.context(...)`、`dsh-sandbox-policy`、`ctx.sessionQuery`、`dsh-llm-replay`、`dsh-llm-mock-server`），一律**先用满原生**，严禁在插件层重造第二套同类机制或平行事实源。
2. **铁律 ②（防重犯升格）**：同族机制出现 **第 2 次漏网 Bug** 时，强制从“字面回归”升格为**类级资产**（`ParseGap` 差分、提交边界故障矩阵、`fast-check` PBT、或 `checks/mutants/` 权限/围栏变异体）。
3. **铁律 ③（运行态前置）**：所有本该是零容忍的 BizSim Minefield（`VALIDATE.md` / `panel/verdicts/*` 越权写、`validator` 读 `EXECUTE.md` / `verdicts`、H2 前 `FINAL.md`），绝不留在事后 `trace-log.ts` 记日志或 Prompt 里碰运气，必须前移到 `ctx.tools.guard()` + `{ when }` + `tools/pre-execute`。
4. **铁律 ④（只补原生有意留白）**：`packages/bizsim-pack` 与仓内门禁只做 DSH 原生明确不包的部分——领域静态工件预检、`SKILL.md` 回归、非等价重试与策略拒绝硬熔断、三域防作弊与抑制注释治理、以及基于 `$0` 原生测试栈的 BizSim 场景矩阵。
