---
topic: single-agent-harness-borrowing
intent: 逐章审计 ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering 及其全部直链上游章节（RE-01/02/03/11/12/21/22/31/41/51），建立「上游实证与边界 × vendor/dsh 原生度 × 本仓现状 × 处置结论」1:1 台账
---

# 上游全章节机制审计台账：`single-agent-engineering` × `vendor/dsh` × `ai_dsh_bsimulation`

> 本台账配套 [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) 与 [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md)，对知识包 `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering/`（`README.md`、`BRIEF.md`、`probes-and-gates-map.md`）及其跨接的 `MODEL.md` 与 `RE-01 / RE-02 / RE-03 / RE-11 / RE-12 / RE-21 / RE-22 / RE-31 / RE-41 / RE-51` 上游交付章做 **1:1 机制抽丝剥茧**。
>
> **证据纪律声明**：
> - 上游多组新近论文实证在上游自身 `claims-audit.md` 中标注 `F / 待人裁决`（含特定作者同源/厂商 COI 披露，如 `Passau` 系、Microsoft、Restate/Temporal、Apple/ToolSandbox 等），且所有统计值均有严格数据集分母与实验边界；
> - 下表严格保留每项数字的**原始实验边界与“不能支持什么”**，绝不把合成基准或特定框架指标夸大为本仓保证值；
> - 按项目边界规避全路径硬编码，引用上游路径均写作 `ai_dev_harness_testing/...` 行内代码。

---

## Track A · 全 Harness 方法论底座与 Pre / In / Post 治理（`MODEL.md` / `RE-01` / `RE-02`）

| 上游章节与核心机制 | 关键实证与边界/分母提醒 | `vendor/dsh` 原生已有度 | 本仓现状（精确锚点） | 处置归类 | 归属系统 | 主报告切口 |
|---|---|---|---|---|---|---|
| `MODEL.md` **四正交轴、七条破产假设与适配五问** | 把“对象平移”（覆盖率↑/单跑均分↑/自评绿 ≠ 真正行为守恒）列为第一失真源；适配需先做五问与原生翻译 | 本身是方法论框架，DSH `AGENTS.md`（不推论未跑验证、先红后绿）同源一致 | [`docs/engineering/evaluation.md`](../../../../docs/engineering/evaluation.md)、[`docs/engineering/testing.md`](../../../../docs/engineering/testing.md)、`checks/quality/gate-red-proofs.json` 已体现部分思想，但 781 Bug 仍显对象平移 | **已有+深化** | 双系统 | §1.2 + §3 |
| `RE-02 Ch.01–02` **软规范规模失控 & 上下文地图与字节上限** | `CRITICAL: NEVER` 在 Markdown 规模化后失效；`AGENTS.md` 宜保持百行导航地图 | `vendor/dsh/AGENTS.md`、`dsh-agent-instructions` 自带双链字节封顶 `65536 B` 与帧转义 | 本仓 [`AGENTS.md`](../../../../AGENTS.md)、`probes/analyze/surface-audit.ts`（L91 字节上限表）、`checks/gates/doc-maps.ts` 已严控，且遵循 `R-015` | **已有（守住）** | 双系统 | §1.1 |
| `RE-02 Ch.03` & `03-linter-deep-dive/02–04` **绕过经济学、`Lint=(P,R,P',O,C)`、报错即 Prompt、抑制注释治理** | 人类历史仓 `50.8%` 抑制完全无用；一条文件级抑制可跨 `264+` 行吞 `56` 条警；`errors` 必须携带可执行下一步指引 | DSH `dsh-tool-fs`/`sandbox-policy` 已实现“报错即下一步指令”（如 `read then retry`）；无研发期抑制治理 | `checks/quality/lint-ruleset.ts`、`checks/gates/lint.ts` 已管规则集，但 **`trace-log.ts`/`trajectory-diagnose.ts` 中 `bizsim-lint-allow` 缺净增长与无用清理审计**；`egress.ts` 部分 deny 缺下一步命令提示 | **本仓补充·高ROI** | 双系统 | §2.4 + §3 P0-2 + §4 P0-1 |
| `RE-01 Ch.01, 03–04` & `RE-02 Ch.04–05` **`pipefail`、`executed_tests > 0`、短输出背压、防删测、沙箱策略税** | `Boundary-Bench`（`9,612` 试验）：断网沙箱无预热/快失败时，出口拦截占 `90.5%`、均撞 `10.5` 次重试、早停 `2.4%→2.7%`、`97%` 成本耗在绕路（`-7.1..-18.3pp`，总成本 `+16%..+167.3%`） | DSH 原生提供 `dsh-sandbox-local` + `dsh-sandbox-policy`；研发内环不由 DSH 托管 | 研发态已全面具备 `tools/dev/run-silent.sh`、`.githooks/pre-commit`、`tools/dev/pre-push.ts`、`R-052`（`executed_tests > 0`、禁 silent skip）；**缺运行态出口拒绝快失败熔断** | **研发已有·运行态补熔断** | 运行态 | §2.6 + §4 P0-3 |
| `RE-01 Ch.07` **降维借鉴仓外只读 Holdout 场景集** | 同仓 Coding Agent 可同时看源码与局部测试，易出现窄测投机；仅作隔离参考，防刷题泄密 | 不涉及 `vendor/dsh` | 当前 19 个 Eval 切片全在仓内 `probes/eval/cases/` 公开可见 | **本仓补充（CI 阶段可选增强）** | 生产态 | §3 P0-2 |
| `RE-02 Ch.06–07` **7 步规则生命周期、写入因果句柄（`warrant`/`refute`）与定期 GC 抗熵** | *Catastrophic Remembering*：没有写入因果句柄会在模型/宿主升级删减策略时引发盲拆崩塌；`Probe-and-Refine`（SWE-bench 500×4）：指南需精炼边界与定位触发 | DSH 有触发式与归档式 Notes；本仓禁用 `notes/`（`R-047`），用 `openspec/triggers.md` 管部分推迟触发 | 本仓 `T-033` 已做过 Backlog/OpenSpec 体积 GC，但 **32 门禁、`presets/`、`SKILL.md` 缺逐条 `warrant`/`refute` 退场句柄与定期淘汰账本**；781 Bug 中 63.9% `unmapped` | **本仓补充（对齐 `R-047`）** | 生产态 | §2.7 + §3 P2-1 |

---

## Track B · 单体运行态契约、压缩、模拟器、RV 与技能/工件 Linter（`RE-12 Ch.01–07` 全覆盖）

| 上游章节与核心机制 | 关键实证与边界/分母提醒 | `vendor/dsh` 原生已有度 | 本仓现状（精确锚点） | 处置归类 | 归属系统 | 主报告切口 |
|---|---|---|---|---|---|---|
| `RE-12 Ch.01` **MCP / 工具纵向契约：`outputSchema`、`isError` 必透传、`fail-loud`** | 门禁 1 仅测协议一致性，**不能验证财务逻辑对错**，也不能替代副作用快照（$R_b$）与混沌韧性 | `vendor/dsh/packages/core/tools`（`defineTool`）原生支持 `output.schema` 声明与 `ToolErrorInfo` 结构化报错 | `packages/bizsim-pack/src/host/typed-tools.ts` 定义了 3 个工具的 `output.schema`，但 **`CALC_TOOL_PARAMETERS` 的 `values`/`input_units` 留 `additionalProperties: true`**；CLI/工具对永久 vs 瞬态错误缺少明确 `retryable` 标识 | **本仓补充·加固** | 运行态 | §2.5 + §4 P1-3 |
| `RE-12 Ch.02` **压缩断崖（Compaction Cliff）与确定性状态外置** | `ConstraintRot`（7 模型 `1,323` 局）：单次压缩合规率 `0%→30%` 违约（V4/Kimi-K2.5 达 `59%`），软业务规章衰减 `+50pp` 是硬安全 `+6pp` 的 `8.3×`；`ARCBench` 中 `70.1%` 仍保留文本的轨迹里 `21.1%` 仍违约（`2.6×`）；`Compact-Bench`（`146` 会话）：机械抽取 `79.1%` vs LLM 摘要 `≤16.0%` | **`dsh-agent-loop/runtime-context.ts` + `systemPrompt.context(...)`** 原生提供每步去重刷新并在压缩后自动恢复的能力；`dsh-compaction` 保工具配对不断裂 | 已原生外置 `state.json`/`CURRENT.md`/`DECISIONS.md`；**但 `dsh-agent-instructions` 不跟踪 bash 内 `bsim` 改 `CURRENT.md`，`probes/eval/cases/` 零压缩断点切片，尚未接入 `ctx.systemPrompt.context(...)`** | **挖潜 DSH 原生 + 补压缩评测** | 双系统 | §3 P1-3 + §4 P1-1 |
| `RE-12 Ch.03` **合成用户模拟器校验（UFS、提前剧透、`CUEing`、三层扰动）** | `UserProxyBench`（GPT-5.5 均值差距 `15.2` 仅限该基准模型）；`5%` 扰动准入是需校准的工作点而非绝对常量 | DSH 原生交互面是 `user-questions`，无合成用户模拟器 | 本仓在 `openspec/rejected/run.md` **`R-023`**、**`T-023`** 与 `CHARTER.md` §6 明确用确定性 `human/ANSWERS.json` 与真人 L4 走查代替模拟器 | **显式克制·不适用**（仅参考 H0 开放问答） | 不适用 | §5 #3 |
| `RE-12 Ch.04` **对抗/多语种/延迟披露仿真与 `minTurns` 结构化撤工具** | 延迟信息披露 + 过早动作撤工具能直接剥离模型抢跑；中英文多语非终态常在工具参数/description 漏出 | `ctx.tools.register(def, { when })` 原生支持按步动态撤除工具 | `probes/eval/cases/` 仅有 `meta-h0-framing-en/zh` 等；**H2 前 `tool-present` 仍对 Lead 常驻可见**；`T-036` 记录实测 `zh` 运行中工具调用 `description` 出现英文漂移 | **挖潜 DSH `{ when }` + 补非终态评测** | 双系统 | §3 P1-3 + §4 P1-2 |
| `RE-12 Ch.05` **过程合规 & 运行态监视器（RV）：四拦截差分、`scope_id` 隔离、Attempt≠Effect** | IBM `240` 局中通过终态的 `175` 局有 `162/175 (92.6%)` 过程偏离（**须扣除 `E-03` `71/240` 规范主义误报，不可夸大为致命故障**） | **`ctx.tools.guard(fn)` 原生提供单调不可覆写防线**；`tools/pre-execute` + `tools/result` 上下游成对 | `egress.ts` 只护 11 个文件且未进 `tools.guard()`；**`VALIDATE.md`/`panel/verdicts/*`、`validator` 读 `EXECUTE.md`、H2 前 `FINAL.md` 均未在执行前硬拦截**；未做四拦截点同向差分 | **挖潜 DSH `tools.guard()` + 差分验证** | 运行态 | §2.1 + §4 P0-1 |
| `RE-12 Ch.06` **动态 `SKILL.md` 回归、`SkillTriage`、`Excessive Procedure` 与 `SKILL.state`** | `SkillTriage`（307 例技能故障）：`68.8% (86/125)` 功能失败由**相关技能**而非无关技能诱发，最高 `+451%` Token（注意系负面定向集）；`SKILL.state` 实证集中于 Gemini-3-Flash（`12%` 开源 JSON 失败） | `dsh-tool-skill` 管发现/注入/`disable-model-invocation`；BizSim 自身 `bsim` + `state.json` 已承担主要结构化状态机 | 12 份 `SKILL.md` 仅查字节预算；**零跨技能触发冲突路由测试，零同轮 `with_skill` vs `without_skill` 配对回归与 Token 上界（`≤2.0×`），缺倒置题审计** | **本仓补充·高ROI** | 生产态 | §2.5 + §3 P1-2 |
| `RE-12 Ch.07` **Agent 工件零 LLM 静态预检（MCP/Skill/Eval）** | 仅可捕获加载前可判定硬缺陷（Schema 开放、引用悬空、描述冲突、清单元信息缺失），**不证明运行期行为正确** | `dsh-tools` 加载时校验参数 DSL；`standard-schema` 验证插件 Config | `probes/analyze/surface-audit.ts` 仅检字节预算与时间戳正则；缺 12 份 `SKILL.md` 与 `typed-tools` 联合工件静态预检（合入现有门禁/审计即可） | **本仓补充·高ROI** | 生产态 | §2.5 + §3 P0-4 |

---

## Track C · 离线 Eval 工程与模型/版本演进（`RE-11 Ch.01–06` 全覆盖）

| 上游章节与核心机制 | 关键实证与边界/分母提醒 | `vendor/dsh` 原生已有度 | 本仓现状（精确锚点） | 处置归类 | 归属系统 | 主报告切口 |
|---|---|---|---|---|---|---|
| `RE-11 Ch.01–02` **Evaluator No-op/Gold 自检、独立后端真态、`Rc`/`Mb=0` 与 `pass@k` vs `pass^k`** | `RE-01`（`60,000` 轨迹）：即使 `temp=0`，`pass@5=52.9%` 下 `pass^5` 仍可跌至 `15.5%` | `vendor/dsh/packages/test-support/session-snapshot`（带固定点脱敏）已被复用 | **`probes/eval/`（`oracle.ts`, `stats.ts`）已经高水准实现 `Rc`/`Mb=0`/Minefield/ECG/`pass@k`/`pass^k`/`--self-check`**；**一手盲区：`oracle.ts` L505/L523 漏计 `bizsim_calc` 且 `--self-check` 缺多写副作用探测** | **已有·修真盲区** | 生产态 | §2.2 + §3 P0-3 |
| `RE-11 Ch.03` **Error-Analysis-First、Judge 校准、禁同家族与未校准阻塞门禁** | `Cry Wolf`：未校准检测致 `99.4%` FP，校准后精确率提升；硬判据必须剥离回代码确定性检查 | DSH 无 LLM Judge，坚持确定性 `session-snapshot` | 本仓 [`openspec/rejected/repo.md`](../../../../openspec/rejected/repo.md) **`R-054`** 与 `openspec/policies/agent-eval-and-harness.md` 已明文禁止未校准/同家族 LLM Judge 当发布门禁 | **已有+克制（守住 `R-054`）** | 生产态 | §5 #4 |
| `RE-11 Ch.04` **Eval Harness 内部暗坑（Gate 04b：版本钉死、禁 cache、leak check、anti-`tau2#499` 异常透传）** | `tau2-bench#499` 实证重放器在 `15/114` 任务吞掉工具异常反给零操作打满分 | `dsh-llm-replay` 提供 `assertConsumed()` 与显式异常副作用侧车 `replay.override.json` | `probes/eval/` 已要求 pin 与真实 CLI/snapshot diff；可在 Gate 04b 视角补清单预检（禁隐藏答案泄密、`temperature`/`seed` 显式声明与吞错审计） | **本仓补充（收口 P0-4）** | 生产态 | §3 P0-4 |
| `RE-11 Ch.05` **四阶降本与 `10%` 轨迹质心抽样 + Core/Edge（Kennard-Stone）** | 在 `≥2–3` 次冷启动基线前提下，`10%` 质心子集耗 `10.48%` Token（`-89.5%`）、RMSE `4.00%–4.31%`、最坏误差 `8.56%–8.95%` | DSH 区分无密钥单测/快照 vs `test:e2e` 真模型梯 | `tools/dev/pre-push.ts`、`probes/eval/` 与 `.github/workflows/release-canary.yml` 已做路径分层与触发运行，可扩展 `10%` 子集日常 `advise` 路由 | **已有+增量优化** | 生产态 | §3 P2-2 |
| `RE-11 Ch.06` **模型漂移、三重 SHA 钉死与条件 `NFR`（严格区分 $M_{\text{old}}=1$ 与 $N$）** | `Sheng & Lu`（6 升级×6 基准）：总分涨 `+1.2..+23.6pp` 时条件 NFR（分母 $M_{\text{old}}=1$）仍达 `10.1%–55.2%`；`MUSCLE` **不支持换词表与闭源 API** | DSH 固定配置要求显式选型、无静默切换 | `probes/eval/run.ts` 已有 `(model, packDigest)` 概念，但缺少正式版本迁移门禁下的**条件 NFR 报告与核心切片负翻转一票拦截** | **本仓补充（升级门禁）** | 生产态 | §3 P2-2 |

---

## Track D · 编排边界、`test-support` 重放、混沌注入、熔断与协议（`RE-21` / `RE-22`）

| 上游章节与核心机制 | 关键实证与边界/分母提醒 | `vendor/dsh` 原生已有度 | 本仓现状（精确锚点） | 处置归类 | 归属系统 | 主报告切口 |
|---|---|---|---|---|---|---|
| `RE-21/01/03` **Parnas 四边界与 `L0→L4` 梯（反 *The Orchestrator's Tax*）** | 避免无上限全量透传造成上下文二次方膨胀，窄子代理只承担隐藏噪音与盲审隔离 | `vendor/dsh/packages/subagent`（`tool-subagent` + `maxDepth: 1`） | BizSim 本身就是标准的 **`L2` 单写者 `lead` + 4 窄子代理**；可加强子代理紧凑完成信封并严拒升至多写者 `L4` | **已有 `L2`·紧信封** | 运行态 | §4 P2-2 + §5 #6 |
| `RE-21 Ch.03` **协议层非侵入故障注入、`partial_success` 静默编造、`Verification-First`** | *Loud vs Quiet*（`1,920` 试验）：显式检出 `91.3%` vs 静默错值 `58.8%`（`39%` 带入），**写提示词要求自检无效**；*RetryRealistic*（`2,100` 跑）：`partial_success` 驱动 `38.3%` 自信编造；行为裁判一致率仅 `67%` → 用 `Verification-First` 止损 | **`vendor/dsh/packages/test-support/llm-mock-server`** 支持 20+ 种确定性流故障与 `partial_disconnect`/`malformed_json` | 目前仅 `tests/evidence/llm-fault-recovery.e2e.ts` 覆盖 2 条 LLM 传输场景；`typed-tools` 缺少永久/瞬态错误区分，`web_fetch` 入库前缺截断/空体校验 | **挖潜原生 `llm-mock-server` + 加固工具入库检查** | 双系统 | §3 P1-1 + §4 P1-3 |
| `RE-21 Ch.04` **开源编排 4 类默认暗坑 + 控制面静态审计（含 Gate 04c 拓扑提示）** | Apsis（`135/135` 过原生校验）vs IAL-Scan（纯静态 `272/340 ≈ 80%` 误报，仅宜 `advise`）；`Boundary-Bench` 见 Track A | `dsh-agent-loop` 原生用 `TOOL_OUTCOME_UNKNOWN`/`ABORTED_BEFORE_DISPATCH` 与明确 `dsh-llm-retry` 规避了 LangGraph/AutoGen 多项暗坑 | 本仓未用 LangGraph/CrewAI，且单写者 + 固定 4 子代理不含动态无界环；不需要照搬繁重图拓扑静检（防 80% 误报），仅保留确定性步/预算与断网快失败上限 | **DSH 已避坑·只借快失败上限** | 运行态 | §4 P0-3 + §5 #9 |
| `RE-21 Ch.05` **`$0` Cut-Point 重放、崩溃幂等双写与跨天语义版本钉死** | Microsoft `Chronicle`（`23 µs`、`6/6 vs 0/6`、杀 `51/82` 行为变异体 vs 全桩 `0/192`；注意有 6 大限制且活写须套沙箱）；跨天重启 `0–10 → 0–100` 量纲静默腐败 | **`vendor/dsh/packages/test-support/llm-replay`**（`childFiles`+侧车覆盖）就是现成重放器！`dsh-agent-loop` 防未决重放 | 仅极少量示例复用 `llm-replay`；`BUG-781..792` 刚暴露 11 条写路径提交崩溃原子性缺失；`R-028` 钉了 pack/schema，可补强 `method_version` 量纲冻结 | **挖潜原生 `llm-replay` + 合并故障矩阵** | 双系统 | §3 P1-1 + §4 P2-3 |
| `RE-21 Ch.06` **Ring 2 零 LLM 硬熔断（非同参无进展）与观测器自检（`Wei Wu O1–O10`）** | `Who&When`（184 真实失败）：LLM 步级精确率仅 `3.45%–13.79%`；`TRAIL` OTel 峰值 `8.25M` tok 触发 `3/8` 模型 CLE 崩溃；**非同参连击 `12.5%–22.2%` vs 精确重复 `0.8%–1.8%`**；观测器自身必须做抗消极失效测试 | **`dsh-repeat-tool-reminder`** 已包揽精确同参劝告 + `dsh-timeout-policy` 包揽超时；官方明确不否决、不管非同参 | 本仓 `trace-log.ts` 与 `trajectory-diagnose.ts` 全部为事后识别，**无主动零 LLM 熔断**；同时绝不引入重型 AI 归因器（`Who&When` 仅 3–14% 精度） | **本仓补充（严守只读豁免与 `O1–O10` 自检）** | 运行态 | §2.6 + §4 P0-3 |
| `RE-22 Ch.01` **横向 A2A Agent Card 预检与 ISO/IEC 9646 TCK 反假绿分母** | `NOT TESTED` 留在分母扣分、`MANUAL` 单列不放绿；公网卡片 JWS/Schema ≠ 运行态合规 | DSH 本地内置插件通信，未涉跨企业公网 A2A HTTP/gRPC 发现 | 本仓不建跨组织 A2A 协议栈；**仅借鉴其“`NOT TESTED`/未执行条款必留分母扣分，不可因部分跳跑虚高 100%”**思想（巩固 `R-052`） | **协议栈不适用·只借分母纪律** | 生产态（理念） | §5 #9 |

---

## Track E · 动态武器、形式化轻量防作弊、数据化契约与探索分工（`RE-31` / `RE-41` / `RE-51` / `RE-03`）

| 上游章节与核心机制 | 关键实证与边界/分母提醒 | `vendor/dsh` 原生已有度 | 本仓现状（精确锚点） | 处置归类 | 归属系统 | 主报告切口 |
|---|---|---|---|---|---|---|
| `RE-31 Ch.01` **增量 Diff 变异测试**（`StrykerJS --incremental`） | 仅针对改动代码及可达测试筛选，解决全库慢编译算力墙 | 本仓 TS 仓不绑定上游具体脚本 | 已有 62 手工变异体 `checks/mutants/run.ts`，但**分布严重偏斜在文书解析（0 个在 `commands/*` / `typed-tools` / 权限）且未接入增量 Diff 模式** | **已有·按高危接缝扩编** | 生产态 | §2.3 + §3 P0-1 |
| `RE-31 Ch.02` **`ParseGap`（护栏解析器 vs 真实执行差分）与 Tool-Call Smuggling** | 8 款 Coding Agent 全数 16/16 越界、17 个 Shell 分裂根因；现网 `558/4,693 (11.9%)` MCP Schema 分裂 | `tool-testkit` 可驱动真工具执行管道 | **`BUG-750..772` 正是标准 `ParseGap`**；`tests/hitl/egress.spec.ts` 仍是逐条字面清单，尚无双解析器统一差分矩阵 | **本仓补充·最高 ROI** | 生产态 | §2.3 + §3 P0-1 |
| `RE-31 Ch.03, 05` **双轨 PBT（`fast-check` 反例锁种）& 特征快照反 `-u` 刷绿** | TS 生态 `fast-check` 确定性 `seed`/`path` 重放极适合状态/解析边界；严禁盲目覆盖快照 | `dsh-session-snapshot`（固定点脱敏）、`vitest` | `packages/bizsim-pack` 客户端契约已有 `fast-check`，**`egress.ts`、`paths.ts`、`state.ts` 写围栏尚未用 `fast-check` 与反例锁种** | **已有扩展** | 生产态 | §3 P0-1 + §6.1 |
| `RE-31 Ch.06` **Triage 工厂：RELAY 硬证准入 & *Who Verifies the Builder?* 新鲜上下文隔离** | RELAY（30 OSS-Fuzz）：纯读码报告 `29%→33%`（`15/30` 找错位置）vs 确定性堆栈 `26%→63%`；新鲜上下文 `p=0.006` 而换第二厂商无显著增益 | 无 | `_backlog/bugs/` 要求填可复现与红绿证据；面对 AI 探索大量发洞时可把 RELAY 一键 PoC 准入和新鲜隔离复核制度化 | **本仓补充** | 生产态 | §3 P1-4 |
| `RE-31 Ch.07` **`RES-REM` 权限撤除变异 & 副作用检验器自检** | 10 工作流 / `1,084` 变异体 / `29,601` 跑：`RES-REM` 仅抓 `19%–28%`（漏 `72%–81%`）；AppWorld/WorkArena 漏抓多余写 | `preset.patch.yml` 属 BizSim 包声明 | 仓库内 **0 个权限/角色隔离变异（`RES-REM`）**；`oracle.ts` `--self-check` 缺“未请求多写一次”检测 | **本仓补充·高ROI** | 生产态 | §3 P0-1, P0-3 |
| `RE-41 Ch.01, 05–06, 08` **`AgentLTL` 时序轨迹检验、三面防作弊、三权分立边界** | *Gate Presence ≠ Safety Invariant*（20/20 门禁被掏空）；`DDOR`（最小拒答短语）可用于过度拒答排查；**三权分立重型闭环仅限核心等级 3–6，禁一刀切普通前端** | DSH 无通用代码形式化工具 | 已有 L3.5 Minefield 轨迹概念；缺乏跨 Code/Tests/Checks 的三域防掏空守卫；重型形式化证明器（Lean/Rocq/BMC）不适用 | **借三面防作弊与 `AgentLTL` 语义·拒重证明器** | 双系统 | §3 P0-2 + §4 P0-1 + §5 #9 |
| `RE-51 Ch.02–03, 05` **数据化契约、禁止精匹配开放文本、Gate 05 三域只读锁** | *Markdown Is Not a Firewall*（4 Agent × 20 仓，规则文件令隐藏测 `98.2%→90.9%`）；SWE-bench 出现 `22.4%–57.8%` 错补丁放行 | DSH 预设/配置采用声明式 YAML，天然倾向 Tests-as-Data | `tests/lib/gates/grammar-corpus.spec.ts` 已走数据语料路线；需补齐 **CI 三域写保护检测**（防修改源码同步削弱断言） | **已有深化 + 补三域防线** | 生产态 | §3 P0-2 |
| `RE-03 Ch.01–06` **Browser / GUI 视觉 Oracle 盲区、防自愈放水、SBTM 探索分工** | 截图≠后端落账，需 `--isolated` 防串状态与步骤缓存跳断言；人类掌管 SBTM 探索章程与发布否决，Agent 当 `Toolsmith` | `vendor/dsh/packages/test-support/client-runtime`、`remote-mock` | 本仓已有 `probes/e2e/dom-replay.ts`、全客户端 66 插件测试与真实 CLI 探针；探索季主要缺 **SBTM 章程固化 & 探索资产直入提交区**（不留在被 gitignore 目录） | **已有·完善探索分工制度** | 生产态 | §3 P2-3 |
