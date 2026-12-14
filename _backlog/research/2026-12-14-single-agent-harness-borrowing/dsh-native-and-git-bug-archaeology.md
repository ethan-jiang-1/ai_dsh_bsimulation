---
topic: single-agent-harness-borrowing
intent: 盘点 vendor/dsh 原生组件/钩子/测试设施在本仓的复用与闲置现状，并考古 Git 历史 781 条归档缺陷的波次与结构性根因，为生产态与运行态的 DSH-First 借鉴提供事实底座
---

# `vendor/dsh` 原生能力盘点 & Git 历史 781 条漏网 Bug 考古

> 本文是 [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) 的双底座实证支撑材料：
> - **上篇** 回答「在不动 `vendor/dsh` 哪怕 1 个字节的前提下，DSH 原生究竟已经给了多少高质量元件、我们用上了多少、又把哪些白白闲置或另起炉灶了？」
> - **下篇** 回答「Git 历史里高达 899 次 `BUG-` 提交（`escape-rate` 累计 781 条归档缺陷、且近期 `prove-red` 覆盖超九成），为什么门禁全绿时仍然一波波漏出同类缺陷？」

---

## 上篇：`vendor/dsh` 原生能力深挖——已用 / 闲置未用满 / 原生有意留白

本仓宪章 [`CHARTER.md`](../../../CHARTER.md) 与 `openspec/rejected/`（如 `R-054`）明确确立了 **DSH-First** 原则：`vendor/dsh` 是不可修改的只读宿主权威；任何运行态与测试态增强，必须先查 `vendor/dsh` 原生提供了什么，只有当框架有意留白或无法直达业务不变量时，才由 `packages/bizsim-pack` 轻量补齐。

对照 `vendor/dsh/AGENTS.md` 与 `vendor/dsh/packages/README.md`，与本项目生产态、运行态质量强相关的 **10 组原生能力**现状如下：

| DSH 原生能力族 | DSH 原生真实提供的能力（源码实证） | 本仓复用现状 | DSH 原生明确留白 / 边界 | DSH-First 借鉴结论 |
|---|---|---|---|---|
| **1. 工具管道与单调硬守卫**<br>`vendor/dsh/packages/core/tools/README.md` | 5 段管道：`tools/pre-execute`（可重排 allow/deny/ask）→ **`ctx.tools.guard(fn)`（单调同步否决：一票拒绝后后续监听器无法翻回 allow）** → `tools/execute` → **`tools/post-execute`（可改写/阻断或注入不污染审计载荷的 `additionalContexts`）** → `tools/result`（弱观察）。另配 `{ when }` 按步撤除工具、`ctx.tools.restrict(filter)` 作用域掩码 | `packages/bizsim-pack/src/host/typed-tools.ts`（L597–614）已给 3 个类型化工具用上 `{ when }` 与 `tools.guard()`；但 `packages/bizsim-pack/src/index.ts` 对 `egress.ts` 仅挂可重排 `tools/pre-execute`，且对 `VALIDATE.md` / `panel/verdicts/*`、`validator` 读 `EXECUTE.md`、H2 前 `FINAL.md` **完全未用 `tools.guard()` 拦截** | DSH 不懂 BizSim 的 `state.json` 相位、H2 决策与角色权限关系，需要插件自己把业务谓词注册到 `tools.guard()` 与 `tools/pre-execute` | **直接吃满原生 `ctx.tools.guard()` + `{ when }` + `ctx.tools.restrict()`**，把 3 个运行态 Minefield 从事后日志/Prompt 劝说升级为单调硬拦截 |
| **2. 循环卫生与超时守卫**<br>`vendor/dsh/packages/guard/README.md`<br>`vendor/dsh/packages/guard/repeat-tool-reminder/README.md` | `dsh-base` 默认启用 `@deepseek-ai/dsh-repeat-tool-reminder`（在 `tools/post-execute` 统计 `(toolName, canonicalArguments)` 精确连续重复，默认 `[3, 5, 8]`，**计入被拒绝调用**，经 `additionalContexts` 注入提示，支持 `include`/`exclude`）与 `@deepseek-ai/dsh-timeout-policy` | 未禁用、正常继承；但运行态无主动熔断，`trace-log.ts` 只做 `tools/result` 事后记 `smell`，`trajectory-diagnose.ts` 仅事后诊断 | `repeat-tool-reminder` 文档明言两项有意留白：① **只劝告不否决**（Advisory, not veto）；② **只识精确同参**，参数微调（换路径写法/改脚本片段）即清零计数 | **禁止重造“精确重复提醒器”与“单工具超时”**；仅利用原生 `tools/post-execute` + `tools.guard()` 补两把原生留白：**策略拒绝快失败** + **非等价参数无进展重试熔断** |
| **3. 进程/文件沙箱与读前观察**<br>`vendor/dsh/packages/sandbox/README.md`<br>`vendor/dsh/packages/sandbox/sandbox-policy/README.md`<br>`vendor/dsh/packages/fs/fs-observation-policy/README.md` | `dsh-sandbox-local`（Linux bwrap/Landlock、macOS Seatbelt、Windows ACL 受限令牌）+ `dsh-sandbox-policy`（统一 bash/fs/terminal 的 `read-only` / `workspace-write` / `danger-full-access`，支持 `registerWritableRoot(session, dir)`）+ `dsh-fs-sandbox` + `dsh-fs-observation-policy`（读前写与 `FS_STALE_VERSION`，0.2.2 默认关闭） | `trace-log.ts`（L187, 454）已能识别 `[sandbox: file access denied...]` 拒绝标记，`cordis.patch.yml` 遵循默认关闭 `fs-observation-policy`；但 `egress.ts` 仍主要靠 Shell AST/正则守护同目录单文件（导致 `BUG-732..772` 连环绕过） | OS 沙箱按**目录级别**（workspace root / extra roots）而非同 case 目录内特定单文件授权（`state.json`、`ANSWERS.json` 与 `work/*.md` 同在一个 case 目录） | 遵循 `openspec/triggers.md` **`T-032`**：目录级或只读子代理隔离尽量借力原生 `dsh-sandbox-policy`；同一 case 内细粒度单文件保护继续放在 `egress.ts` + `tools.guard()`，不再假装正则能充当对抗级 OS 沙箱 |
| **4. 压缩与 Runtime-Context 自动重锚**<br>`vendor/dsh/packages/compaction/compaction/README.md`<br>`vendor/dsh/packages/core/agent-loop/src/runtime-context.ts`<br>`vendor/dsh/packages/context/agent-instructions/README.md` | `dsh-compaction-basic` + `dsh-compaction-tool-result-pruner` + `/compact`（日志锁保证 `compaction/start`..`end` 与工具配对完整）；**`systemPrompt.context(...)` + `RuntimeContextProjection` 每步自动刷新运行时事实，并经 `deepEqualJson` 去重、在摘要压缩后自动覆盖重建** | `presets/lead/preset.patch.yml` 目前依赖 `dsh-agent-instructions`（含 `CURRENT.md`）。但 **`agent-instructions` 文档明确指出只跟踪一等 fs 工具（`read`/`write`/`edit`），不跟踪 `bash` 内 `bsim` CLI 对 `CURRENT.md` 的更新**；一旦经过 `bash` 推进相位或触发 `/compact`，上下文易漂移 | DSH 不知道 BizSim `CURRENT.md` 何时被 `bsim advance` 改写，也不主动在压缩后替插件重写相态与约束摘要 | **零黑科技直吃原生接缝**：按 `dsh-sandbox-policy`（`src/index.ts` L182–193）同款模式，通过 `ctx.systemPrompt.context(...)` 注册紧凑的 BizSim case 运行时事实提供者（直接落地 `T-012`），压缩后自动重锚 |
| **5. AgentLoop 容错与中断恢复**<br>`vendor/dsh/packages/core/agent-loop/README.md` | `dsh-agent-loop` 在中止/异常关闭前会为未完成工具调用自动写入 **`TOOL_OUTCOME_UNKNOWN` / `TOOL_NOT_STARTED` / `ABORTED_BEFORE_DISPATCH`**（绝不盲目重跑不确定写操作）；由 `dsh-llm-retry` 负责模型传输重试，避免黑名单异常写放大 | 已经原生受益；`tests/evidence/replay-hang-interrupt.e2e.ts` 验证了 `session/cancel` 中断收敛 | 不负责工具业务返回值真伪（如 `web_fetch` 截断/部分载荷 `200 OK`）与跨命令状态原子性 | 传输与工具中止恢复信任原生 `dsh-agent-loop`；本仓聚焦 `bsim` 事务提交原子性、`typed-tools` 严格返回协议与外源验证优先 |
| **6. 原生会话查询与谱系**<br>`vendor/dsh/packages/session-query/README.md`<br>`vendor/dsh/packages/bundle/base/cordis.patch.yml` | `dsh-base` 默认已挂载 **`ctx.sessionQuery`**（`dsh-session-query-sqlite` 在 `openAt: never` 模式下不打开 SQLite 即可提供精确日志读、标题与子代理谱系 `lineage` 追踪，不受压缩遮蔽）+ `/export` 导出 | `packages/bizsim-pack/src/lib/session-log.ts` 与 `src/lib/trajectory-diagnose.ts` 自研扫描 `.jsonl` 与 `/export` zip，历史上已产生 `bounded-session-scan` (11) + `session-trace-contract` (7) = **18 个 bug** | `ctx.sessionQuery` 是运行时宿主服务，独立离线 CLI（脱离 `dsh` 启动进程检查某目录）仍需直接读盘上文件 | 宿主在线路径（host/cockpit）优先收口至 `ctx.sessionQuery`（对齐 `R-022` Reopen 条件）；离线读取严格复用上游格式常量与归档适配器，不再复制目录扫描逻辑 |
| **7. 原生技能目录与子代理底座**<br>`vendor/dsh/packages/skill/tool-skill/README.md`<br>`vendor/dsh/packages/subagent/tool-subagent/README.md`<br>`vendor/dsh/packages/deliverables/README.md` | `tool-skill`（digest 增量目录 + `/name` 手势 + `disable-model-invocation`）；`tool-subagent`（独立 `agentPreset` + `maxDepth: 1` + 自动 completion notice）；`tool-present`（显式交付物声明） | 已用齐 `tool-subagent` 四角色、`bundledSkillDir` 隔离技能根、`tool-present` 交付；但 `tool-present` 始终对 Lead 可见 | `tool-skill` 不检验 12 份技能间的描述冲突或回归退化；`tool-subagent` 回传自由文本，不校验跨文件数字一致 | 生产态补 `SKILL.md` 静态预检 + 触发/配对回归；运行态用 `{ when }`/`tools.guard()` 在 H2 前锁定 `present` 并规范子代理回传信封 |
| **8. 原生 `$0` 测试与混沌工具链（8 包）**<br>`vendor/dsh/packages/test-support/README.md`<br>`llm-replay/README.md` / `llm-mock-server/README.md` | DSH 自带完整 8 件套：`session-snapshot`（含固定点脱敏）、`llm-replay`（含 `childFiles`、`replay.override.json`、`assertConsumed()`、`{{fromRequest:<regex>}}`）、`llm-mock-server`（20+ 种确定性流故障 + seeded `random`）、`agent-loop-testkit`、`tool-testkit`、`client-runtime`、`remote-mock`、`loader-smoke` | 已接入其中 6 件，**但重放与混沌端极度欠饱和**：`llm-replay` 仅少量用例（`probes/eval/run.ts`、`replay-hang-interrupt.e2e.ts`、`subagent-replay.e2e.ts`）；`llm-mock-server` 仅 2 条传输恢复用例（`llm-fault-recovery.e2e.ts`） | 原生 `llm-replay` 侧重录制会话与注入 `throw/hang`；在 **LLM 决策边界切口（Cut-Point）回放实运行 CLI 故障**、`ParseGap` 跨解析矩阵需本仓自建用例集喂入 | **把已有 DSH `test-support` 吃透而不是再买 `promptfoo`/`deepeval`**：用 `llm-replay` 承接 `$0` Cut-Point 线上失败回流，用 `llm-mock-server` 压测 BizSim 全流程混沌与熔断，用 `tool-testkit` 跑 `ParseGap` 差分 |
| **9. 条件可见性与提示组装**<br>`vendor/dsh/packages/core/tools/README.md`<br>`vendor/dsh/packages/core/agent-loop/README.md` | `register(def, { when })` 每步仅评估一次（失败即 `TOOL_ACTIVATION_FAILED`，不静默放行），条件为假时在 schema、PTC 绑定与执行三端同时隐藏 | 仅用于 `bizsim_calc` / `bizsim_state` / `bizsim_check` 三件套的 `isLeadActiveCase` 门控 | 原生不会根据 BizSim 的 `phase` 或 `sources.json` `restricted` 态势自动隐藏 `present` / `web_fetch` | 对本仓自有工具及组合策略扩大 `{ when }` / `restrict` 阶段撤权应用，把“不应调用”变为“模型看不见也调不到” |
| **10. 实验/演进能力（谨慎观察）**<br>`vendor/dsh/packages/extensions/` / `workflow/` | `extensions` 支持模型运行期自改挂载；`workflow` / `team` 支持复杂共享看板协作 | 本仓 bundle (`cordis.patch.yml`) 有意关闭 `ui-agent-team`、`ui-workflow-run`、`ui-cordis`，守住单写者 Lead + `L2` 隔离边界 | 若开启将破坏 `R-014`、`R-019`、`packages/bizsim-pack/README.md` 边界 | **明确不用**：这几项原生包属于多写者 `L4` / 自修改演进区，恰恰构成 [`openspec/rejected/`](../../../openspec/rejected/README.md) 边界之外的克制面 |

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

从 Git 提交时间线看，这些 Bug 并非均匀随机发生，而是呈**三次高密度家族集中爆发波次**：
1. **`2026-11-14 .. 11-28`（语法/文档门禁与 CLI 基础波次，`BUG-001..320`，单日最高 114 次 `BUG-` 提交）**：集中暴露手写 Markdown 正则解析、路径包容与 CLI 标志位漂移。
2. **`2026-12-02 .. 12-07`（探索性大波次 + DSH 0.2.2 适配波次，`BUG-337..641`）**：`projection-writer-sync`、`case-writer-lock`、`bounded-session-scan`、`launcher-host-truth`、`cockpit-022-*` 集中爆发，在 DSH 宿主升级与并发多案场景下成片击穿。
3. **`2026-12-13 .. 12-14`（围栏绕过 + 提交原子性 + 派生视图波次，`BUG-732..792`，单日 142 次 `BUG-` 提交）**：先是 `BUG-732/733/734/741` 围栏绕过，紧接着同类研究 [`../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 统计了 `BUG-750..780`（30/31 为聚簇缺陷），并顺手一击抓出 `BUG-781..787`（随后还引发 `BUG-788..792` 提交原子性补洞）。

---

### 二、六条结构性根因（为什么越补越绿、同族依然一再复发？）

结合 [`../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md`](../../_archive/research/2026-12-14-escape-after-750-780/escape-after-750-780.md) 的切片解剖，放大到 781 条全史视域，共有 **6 条结构性原因**：

#### 根因 1：「按卡点修 + 字面回归」替代了「机制级输入空间与故障矩阵」
- 当一条 Bug（例如某个 shell 绕过拼写或某条命令的半提交）报出来时，96.8% 的修复确实补了 `永久回归` 与 `prove-red`，但其中 **67.6% 只在 `.spec.ts` 里追加一条字面输入或单次局部注入**。
- **恶果是同根家族反复三轮爆发**：
  - **提交原子性与锁族**：`case-writer-lock` (12, `BUG-344..391`) → `lifecycle-transaction` (6, `BUG-765..780`) → `command-commit-atomicity` (11, `BUG-781..792`) —— **近 30 条同根缺陷跨三轮才逐步收敛进统一提交骨架**（Git 提交 `c3703825` 一次改了 11 条写路径）；
  - **受治理写入与出口围栏族**：`host-write-egress-fence` (`BUG-732..734`) + `BUG-741` → `governed-write-authority` (`BUG-750..772`) —— 只要换 `apply_patch`、heredoc、glob、`-C`、`find -fprint0`、`env` 就继续过关；
  - **写者-读者投影脱节族**：`projection-writer-sync` (13) + `artifact-fact-propagation` (13) + `brief-state-honesty` (5) + `cockpit-projection-truth` (4) + `derived-view-fidelity` (2) + `cockpit-022-*` —— 构成 `client-and-host-ui` **218 条逃逸的主体**。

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

#### 根因 6：典型的「对象平移（Object Substitution）」——把过程合规指标当成行为防御指标
- **92.4% 的历史 `prove-red` 率**（近期 14 天更是 100%）与 **32 道仓库门禁全绿**，验证的对象是“卡片字段完备、旧字面例不回退、代码语法风格达标”；
- 被替代、但用户与业务真正依赖的对象却是：“拦截解析器与真实 Bash/OS 执行一致（`ParseGap`）”、“每条写命令任意失败点不留半状态”、“运行态 Minefield 在工具层物理不可逾越”、“长对话压缩或模型切换后工具动作依然合规”。

---

### 三、从原生盘点与 781 Bug 考古直接导出的 4 条借鉴铁律

1. **铁律 ①（DSH-First 优先挖潜）**：凡 `vendor/dsh` 已有正式组件/钩子的领域（`ctx.tools.guard()`、`{ when }`、`ctx.systemPrompt.context(...)`、`dsh-sandbox-policy`、`ctx.sessionQuery`、`dsh-llm-replay`、`dsh-llm-mock-server`），一律**先用满原生**，严禁在插件层重造第二套同类机制或平行事实源。
2. **铁律 ②（防重犯升格）**：同族机制出现 **第 2 次漏网 Bug** 时，强制从“字面回归”升格为**类级资产**（`ParseGap` 差分、提交边界故障矩阵、`fast-check` PBT、或 `checks/mutants/` 权限/围栏变异体）。
3. **铁律 ③（运行态前置）**：所有本该是零容忍的 BizSim Minefield（`VALIDATE.md` / `panel/verdicts/*` 越权写、`validator` 读 `EXECUTE.md` / `verdicts`、H2 前 `FINAL.md`），绝不留在事后 `trace-log.ts` 记日志或 Prompt 里碰运气，必须前移到 `ctx.tools.guard()` + `{ when }` + `tools/pre-execute`。
4. **铁律 ④（只补原生有意留白）**：`packages/bizsim-pack` 与仓内门禁只做 DSH 原生明确不包的部分——领域静态工件预检、`SKILL.md` 回归、非等价重试与策略拒绝硬熔断、三域防作弊与抑制注释治理、以及基于 `$0` 原生测试栈的 BizSim 场景矩阵。
