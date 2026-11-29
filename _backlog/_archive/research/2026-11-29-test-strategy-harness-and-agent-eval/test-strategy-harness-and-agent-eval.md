---
topic: test-strategy-harness-and-agent-eval
intent: 主分析（活文档）：对照外部 RE-01（测试策略）/ RE-02（Harness 护栏）/ RE-04（生产 Agent 评测）三套方法论与 vendor/dsh 原生能力，承接 2026-11-29 首轮测试治理成果，说明已内化进宪章（CHARTER §14）与准入政策的核心律条、本仓真实缺口、DSH 原生复用矩阵，以及 3 张 goal-driven 待落地 Issue 的边界与顺序。
---

# 测试策略、Harness 抗熵与 DSH 原生 BizSim Agent 评测体系研究

> **基准**：`HEAD 62886052`（`vendor/dsh` `0.2.1-rc.5`）· 上游已归档首轮治理：[2026-11-29-test-asset-rationality-and-dsh-native](../2026-11-29-test-asset-rationality-and-dsh-native/README.md)（4 张测试基建卡已全部 `已结`）。
> **外部参照方法论**：`ai_dev_harness_testing/20-deliverables/` 下的 `re-01-test-strategy`（测试策略）、`re-02-harness-engineering`（非测试控制面与规则代谢）、`re-04-agent-eval-engineering`（生产级 AI Agent 本体评测）。
> **宪章内化落点**：不变量已沉淀至 [CHARTER.md §14](../../../../CHARTER.md) 与 [openspec/policies/agent-eval-and-harness.md](../../../../openspec/policies/agent-eval-and-harness.md)（诚实标明当前 `Limit:`，由下方 3 张 Issue 逐一升级为真实 `Detector:`）。
> **实证底座**：本轮套件盘点、DSH 6 包纯 Node 22 导入实测与 bundle 继承核对见同期时点记录 [2026-11-29-dsh-eval-primitives-and-gap-baseline.md](2026-11-29-dsh-eval-primitives-and-gap-baseline.md)。

---

## 0. 核心判断（承接首轮治理，直击真正增量）

1. **客观定性当前水位——准 L2+ 的代码/护栏底座，配一块 L0 的 Agent 本体评测空白**：
   - 首轮治理（[2026-11-29-test-asset-rationality-and-dsh-native](../2026-11-29-test-asset-rationality-and-dsh-native/README.md)）已落地单遍覆盖率、定时器治理、DSH `agent-loop-testkit` 宿主测试、`M48–M54`（54/54 killed）、66 插件 `TestClient.start` 整机测试轨以及 CLI/E2E 瘦身。
   - 拿 `RE-01 / RE-02 / RE-04` 三面镜子重照 `HEAD 62886052`，真正的结构性缺口集中在三块（按杠杆从高到低）：
     1. **最大空白（RE-04）**：[docs/engineering/evaluation.md](../../../../docs/engineering/evaluation.md) 的 **L0–L3 全是无模型确定性门禁**，L1 的 [recorded-turn-replay.e2e.mjs](../../../../tests/evidence/recorded-turn-replay.e2e.mjs) 只重放 1 轮回显 `"BIZSIM-LEAD-RECORD-OK"`，随后直接跳到尚未收集的 50 分钟真人走查 L4（[T-023](../../../../openspec/triggers.md)）。**L3 与 L4 之间缺一整层 `L3.5`：BizSim 多智能体本体阶段切片评测**，改 `presets/`、`skills/` 或换模型时完全无法量化 `fail-plausible`、重试遮蔽（Retry-Masking）、旁路附带损伤（`Mb`）和跨版本条件负翻转（Conditional NFR）。
     2. **次级缺口（RE-01）**：仓内已有 208 套件 / 2,007 用例与 311 张归档 Bug 卡，但缺少**带分母的历史缺陷逃逸归因账本**；缺少**防同上下文放宽基线**（如调大 `maxUncovered`、降低 `branchFloor`、删测洗白 `suite-census`、减变异体）与 `executed_tests > 0` 防空跑保护；且未将 `dsh-session-snapshot` 对齐到真实回放与中断故障诊断。
     3. **抗熵缺口（RE-02）**：根 [AGENTS.md](../../../../AGENTS.md) 已达 138 行（逼近 `process.mjs` 140 行预算、超出 RE-02 百行红线，且存在与 `checks/gates/` 重复的 `Lint Leakage`）；缺少开发侧 `run_silent + pipefail` 输出背压；缺少面向 5 个 preset / 11 个 skill（~45KB 模型可见面）的 `Model Experience / KV Cache` 检查与换代 `Stress-test & Strip` 规则代谢制度。

2. **宪章先行内化 + 检出器跟进（不留纯散文规则）**：
   - 依据本仓宪章纪律，核心方法论原则已同步沉淀为 [openspec/policies/agent-eval-and-harness.md](../../../../openspec/policies/agent-eval-and-harness.md) 并在 [CHARTER.md §14](../../../../CHARTER.md) 登记不变量；
   - `CHARTER.md §14` 当前的 `Limit:` 明确列出待落地的 4 个检出器，由下方 3 张 Issue 在落地时逐项把 `Limit:` 升级为实跑 `Detector:`。

3. **DSH-first 原则大幅压低落地成本**：
   - 实测 `vendor/dsh` 6 个核心包（`@deepseek-ai/dsh-sdk-client`、`dsh-session-snapshot`、`dsh-session-stats`、`dsh-sandbox-policy`、`dsh-workspace-changes`、`dsh-llm-replay`）全部可在**纯 Node 22、零 Vitest 下直接 `import`**；
   - 且 DSH `base` bundle 已原生挂载 `sandbox-policy`、`spill-policy`、`compaction-tool-result-pruner`，`web-app` bundle 已原生挂载 `session-stats`、`workspace-changes`；
   - 因此 BizSim **绝不自研平行评测框架或第二套沙箱/背压引擎**——直接复用 DSH 原生运行时与测试原语，外层仅补极薄的 BizSim 领域 Oracle（Minefield / ECG / `Rc` vs `Rb`）与统计门禁（`repeat >= 3` / 无偏 `pass@k` & `pass^k` / 条件 NFR / 三元组版本钉死）。

---

## 1. 三套外部方法论 × `HEAD 62886052` 缺口对账

| 维度 | 核心方法论要求 | 本仓现状（`62886052`） | 真实缺口（本轮只补增量） |
|---|---|---|---|
| **RE-01 判官与量尺** | 独立 Oracle、带分母缺陷逃逸率账本、防同上下文放宽断言/删测、防 `0` 测试空跑亮绿、反 flake 纪律 | 4 车道 + 208 套件 / 2,007 用例 + 54/54 变异体 + 禁 skip + `prove-red` 已就位 | ① 无基于 311 张历史归档 Bug 卡的**缺陷逃逸率与防线归因分析**；② `coverage-baseline.json` / `suite-census.json` / `mutants/baseline.json` / `complexity-budget.json` 缺“放宽即拦截/强人审”检测；③ `checks/test/run.mjs` 缺显式 `executed_tests > 0` 断言；④ 未复用 `dsh-session-snapshot` 与 `dsh-llm-mock-server`（仅限诊断面） |
| **RE-02 非测试控制面** | 根 `AGENTS.md ≤ 100` 行零 `Lint Leakage`、报错自带修法、外置 `run_silent + pipefail` 背压、规则退出条件（`refute`/TTL）与 `Stress-test & Strip` | 21 个注册 gate + `doc-contract` + `scaffold/AGENTS.md` 60 行已很强；运行态已继承 DSH `spill-policy` 与 `tool-result-pruner` | ① 根 `AGENTS.md` 138 行（超百行硬上限，复述多条 gate 已执法规矩）；② 开发侧缺 `run_silent + pipefail` 静音背压包装；③ 缺规则/Skill 退出机制与 `Model Experience / KV Cache` 审计视角 |
| **RE-04 Agent 本体评测** | 四层架构：第 1 层三元组 SHA 钉死 → 第 2 层只读快照 `Rc`/`Mb=0` + Minefield DAG 一票清零 + 首次过门率穿透重试 + ECG → 第 3 层无政策异源 Judge（克制按需）→ 第 4 层 Trace 回流；`repeat >= 3` 并报 `pass@k`/`pass^k`/条件 NFR | **L3→L4 断层**：`bsim check` + `trajectory-diagnose.mjs`（7 类 smell）+ `src/hitl/answers.mjs` + `dsh-sdk-client` 积木齐备，但未拼成评测体系；真跑仍停留在一次性 `n=1` probe | 补建 **`L3.5` BizSim Agent 阶段切片评测 MVP**：15–20 题只读快照阶段切片 + 空操作/参考解前置自检 + Minefield/ECG/`Rc-Mb` 组合评分 + `DeepSeekHarness` With-key 驱动 + 无偏 `pass@k`/`pass^k`/条件 NFR 报告器 |

---

## 2. `vendor/dsh` 原生能力复用与边界矩阵

> **边界铁律**：`vendor/dsh` 严格只读（`vendor` 门禁）；`packages/bizsim-pack/` 发版源码永不 import `vendor/dsh`（`host-boundary` 门禁）。下列包**仅**在仓库侧的 `tests/`、`probes/` 消费，或通过 DSH 正常 profile/bundle 继承生效。

| DSH 原生能力 / 文档 | 复用位置 | 解决的 RE-01/02/04 痛点 | 已知边界与 BizSim 补薄层 |
|---|---|---|---|
| `@deepseek-ai/dsh-sdk-client`（`DeepSeekHarness` / `HarnessClient`） | `probes/eval/`（新增 `show` 组） | 替代裸 bash `headless.sh`：原生锁 `{ provider, model, reasoningEffort, maxTokens }`、`await using` 阶梯收尸、`scrubbedParentEnv` 凭据擦除、`subscribeSessionTree` 追踪多角色子代理 | 不内置多跑统计；BizSim 外层补 `repeat >= 3` 循环与无偏 `pass@k`/`pass^k`/条件 NFR |
| `@deepseek-ai/dsh-session-snapshot`（`captureWorkspaceSnapshot` / `assertPersistedSessionVersion` / `formatSystemPromptSnapshot`） | `tests/evidence/`、`probes/eval/` | 官方 v4 会话格式断言 + 完整工作区文件树快照比对（天然实现 RE-04 防线 ① `Rc` + 未触碰文件 byte-identical `Mb = 0`） | `defineAcpSnapshotSuite` 入口依赖 Vitest，纯 Node 22 直接使用其纯函数导出即可 |
| `@deepseek-ai/dsh-llm-replay`（`installLlmReplay` / `assertConsumed` / `replay.override.json`） | `tests/evidence/`、`probes/eval/`（keyless 自检与串行切片回归） | 无密钥复放真实多步对话与子代理，`assertConsumed()` 防少调模型假绿 | **已知限制**：`first-call order` 绑定假设子代理串行委派，并发多 Panelist 场景走 With-key `DeepSeekHarness` |
| `@deepseek-ai/dsh-session-stats` + `dsh-token-meter` | 运行态继承（`web-app`）+ 评测会话日志折叠 | 跨压缩/跨重试准确计数 `turns / steps / llmMs / toolMs / decodeTokens`，反 Retry-Masking | `sdk-minimal`/`headless` 若未挂载该 unit，可复用同一纯折叠口径从持久 JSONL 计算 |
| `@deepseek-ai/dsh-sandbox-policy` + `@deepseek-ai/dsh-workspace-changes` | 运行态继承（`base` / `web-app`） | `workspace-write` 单 case 写隔离防跨 case 污染；`workspace-changes` 每轮精准捕获改动文件 | 业务红线（H2 前禁写 `FINAL.md`、Validator 禁读 `EXECUTE.md`）由 BizSim Minefield 负责 |
| `@deepseek-ai/dsh-spill-policy` + `@deepseek-ai/dsh-compaction-tool-result-pruner` | 运行态已由 `base` 挂载 | 原生实现 RE-02 §04 运行态输出背压与确定性 Observation Masking，保 KV-Cache | 仅需在 BizSim 文档与 `Model Experience` 清单中显性确认、绝不在 BizSim 层重复造截断器 |
| `@deepseek-ai/dsh-experimental-session-inspector` + `dsh-experimental-inspector` | 本地人工 Trace 抽读（dev overlay） | RE-04 阶 1 每周人工抽读 20–30 条失败 Trace 的可视化工作台 | 仅开发期本地调试，不进发布默认配置 |
| `vendor/dsh/docs/testing.md` + `dsh-ci-test-reliability/SKILL.md` | `docs/engineering/testing.md`、`evaluation.md` | 吸收 DSH 三条心法：**With-key 一等车道（缺 key 自跳过）**、**`Model Experience + KV Cache effect`**、**反 flake 禁令** | `dsh-experimental-auto-review` 为同模型审校且无沙箱，**禁止**当作硬门禁或评测 Judge |

---

## 3. 分期落地路线图（3 张 Goal-Driven Issue 卡）

严格遵循“先立尺防松动、再补本体评测空白、最后落规则代谢”的顺序，且**三张卡均为 100% 仓库工程/评测/文档面（零 `packages/bizsim-pack/src/` 行为变更）**，每张卡均带可机检验收标准、`CHARTER.md §14` 检出器回填要求与 `/goal` 防偏航护栏：

| 顺位 | Issue 卡 | 核心目标（Goal） | 依赖 | 独立审查要求 |
|---|---|---|---|---|
| **1 / 3** | [2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard](../../issues/2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard.md) | 补齐 311 张归档 Bug 的**缺陷逃逸归因只读分析器**（`probes/analyze/`）、**基线防放宽门禁**（`checks/gates/`）与 `executed_tests > 0` 防空跑断言、对齐 `dsh-session-snapshot` 与中断故障诊断用例，并在 `testing.md` 与 `CHARTER.md §14` 升级对应检出器 | 无（立即起跑） | 触碰 `checks/gates/` 与 `CHARTER.md`，结卡须 `review: user` 或独立 `reviewer: subagent:<id>` |
| **2 / 3** | [2026-11-29-dsh-native-bizsim-agent-eval-mvp](../../issues/2026-11-29-dsh-native-bizsim-agent-eval-mvp.md) | 基于 DSH `sdk-client` + `session-snapshot` + `session-stats` + 现有 `bsim check`/`trajectory-diagnose`/`hitl/answers.mjs`，在 `probes/eval/`（注册 `show` 面）建 **`L3.5` BizSim Agent 阶段切片评测 MVP**（15–20 切片夹具、空跑/参考解自检、Minefield/ECG/`Rc-Mb`、`repeat >= 3` 无偏 `pass@k`/`pass^k`/条件 NFR、三元组版本锁、缺 key 自跳过），并在 `evaluation.md` 与 `CHARTER.md §14` 登记 | 无强阻塞（建议在卡 1 后） | 触碰 `CHARTER.md`，结卡须 `review: user` 或独立 `reviewer: subagent:<id>` |
| **3 / 3** | [2026-11-29-harness-rule-metabolism-and-output-backpressure](../../issues/2026-11-29-harness-rule-metabolism-and-output-backpressure.md) | 根 `AGENTS.md` 瘦身至 `≤100` 行并收紧 `process.mjs` / `doc-contract` 预算、在 `tools/dev/` 下补 `run-silent.sh`（`pipefail` + 静音背压 + 失败落盘）、落地规则退出条件与 `Model Experience / KV Cache` 检查表、加只读 `surface` 预算/缓存风险审计，并更新 `CHARTER.md §14` | 无强阻塞（后续产品侧 Skill 实删另待 `L3.5` 真跑数据驱动） | 触碰 `checks/gates/process.mjs` 与 `CHARTER.md`，结卡须 `review: user` 或独立 `reviewer: subagent:<id>` |

### 明确不做的反模式红线（已入 [openspec/policies/agent-eval-and-harness.md](../../../../openspec/policies/agent-eval-and-harness.md)）
- **绝不**采购/引入重型外部 Eval 平台，**绝不**把 With-key 真模型评测塞进 `pnpm verify` / `pnpm test` PR 阻塞门；
- **绝不**用自由发挥的 LLM 用户模拟器替代确定性 `human/ANSWERS.json`；
- **绝不**在 `L3.5` MVP 阶段引入未校准或同家族 LLM Judge 当自动门槛（也绝不把业务惩罚倍数写进提示词）；
- **绝不**在无 `L3.5` 真跑回归数据前对 `packages/bizsim-pack/presets/` 做“推土机重写”删改；
- **绝不**触碰 `vendor/dsh/` 或在 `packages/bizsim-pack/` 中引入 `vendor/dsh` 依赖。
