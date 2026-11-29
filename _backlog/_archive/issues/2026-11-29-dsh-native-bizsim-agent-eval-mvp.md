---
status: 已结
opened: 2026-11-29
type: Feature
review: agent
reviewed: 2026-11-29
reviewer: subagent:e0a3a459-d714-464b-8ff0-2dab011a217b
review_note: AC1: probes/eval/cases/ (19 slices across 7 categories + probes/eval/fixtures.mjs + docs/engineering/surfaces.md show registration + pnpm probe:eval -- --list); AC2: probes/eval/oracle.mjs (Rc/Mb=0, Minefields, Retry-Masking, ECG, selfCheckOracle) + tests/checks/eval/eval-oracle.test.mjs (5/5); AC3: probes/eval/run.mjs (buildRoleHostPatchYaml Lead/Validator host-plane composition, DeepSeekHarness + dsh-llm-replay smoke, graceful keyless SKIP, sessionId pass-through) + tests/checks/eval/eval-runner.test.mjs (4/4); AC4: probes/eval/stats.mjs (unbiased pass@k/pass^k, triple manifest lock, cross-family judge guard, M_old=1 conditional NFR, global minefield block) + tests/checks/eval/eval-stats.test.mjs (4/4); AC5: docs/engineering/evaluation.md (L3.5 registered) + CHARTER.md §14 (133 lines) + pnpm verify (22 gates PASS) + pnpm openspec:check PASS + pnpm test (215 files, 1908 cases PASS) + pnpm test:coverage & client PASS + zero vendor/dsh or packages/bizsim-pack edits.
---

# Issue: 基于 DSH 原生能力补齐 L3.5 BizSim 多智能体阶段切片评测 MVP

## 问题与期望结果

上游研究：[2026-11-29-test-strategy-harness-and-agent-eval](../research/2026-11-29-test-strategy-harness-and-agent-eval/README.md) · 宪章落点：[CHARTER.md §14](../../../CHARTER.md) + [openspec/policies/agent-eval-and-harness.md](../../../openspec/policies/agent-eval-and-harness.md)。

当前 [docs/engineering/evaluation.md](../../../docs/engineering/evaluation.md) 在 **L3（无模型确定性契约）与 L4（50 分钟真人走查 [T-023](../../../openspec/triggers.md)）之间存在一整层断层**：
- BizSim 交付 5 个 Preset（`lead` / `analyst` / `critic` / `panelist` / `validator`）与 11 个 Skill（合计 ~45KB 模型可见面）驱动多阶段写状态推演，但改了提示词/Skill 或换底层模型时，仓库仅有 `snapshots/surface/assembled.json` 静态字节 diff 和 1 轮回显 `"BIZSIM-LEAD-RECORD-OK"` 的重放测试；
- 无法系统性捕捉 `fail-plausible`（语法合规但瞎编数字/跳过依据）、旁路附带损伤（`Mb > 0`）、过程红线违例（H2 前写 `FINAL.md`、Validator 读 `EXECUTE.md`、未 `present` 调 `publish`）、`gate-thrashing` 重试遮蔽（Retry-Masking）、以及升级/改词导致的单题条件负翻转（Conditional NFR）。

期望结果（Goal）：
- 完全基于 `vendor/dsh` 原生能力（`@deepseek-ai/dsh-sdk-client` `DeepSeekHarness` + `@deepseek-ai/dsh-session-snapshot` `captureWorkspaceSnapshot` + `session-stats` 口径）与 BizSim 现成组件（`bsim check` + `trajectory-diagnose.mjs` + `src/hitl/answers.mjs`），在 `probes/eval/`（注册为 `show` 面）落地一套极薄、可复现的 **`L3.5` BizSim 多智能体阶段切片评测 MVP**；
- 沉淀 **15–20 个高信号阶段切片用例**（覆盖核心合规红线、正反例防过度拒答与 2–3 条中英/改写 1998 蜕变稳定用例），每题自带只读初始 case 快照与确定性 `human/ANSWERS.json`；
- 实现完整 **RE-04 第 1–2 层硬底盘**（三元组版本钉死、评测器空操作/参考解前置自检、`Rc` 与 `Mb = 0` 旁路差分、Minefield 一票清零、`first-attempt` 过门率、ECG 执行-回答一致性、无偏 `pass@k` / `pass^k` 与单题条件 NFR 对比），全部评分与门禁逻辑在 **Keyless `.spec.mjs` 100% 测红→绿**；
- With-key 真模型执行遵守 DSH with-key 政策（缺密钥显式 skip，**绝不进入 `pnpm test` / `pnpm verify` 阻塞门**），并在 `docs/engineering/evaluation.md`、`docs/engineering/surfaces.md` 与 `CHARTER.md §14` 显性登记 `L3.5`。

## 当前情况

- 依赖顺序：**顺位 2 / 3**（建议在顺位 1 卡之后推进，但无硬代码阻塞）。
- 实测前置条件全部就绪：`vendor/dsh/packages/sdk/client/lib/index.js`、`test-support/session-snapshot/lib/index.js`、`test-support/llm-replay/lib/index.js` 均在纯 Node 22 下实测可直接 `import`；`bsim check`、`trajectory-diagnose.mjs`（已含 7 类 smell）、`src/hitl/answers.mjs` 全部现成可用。

## 未决问题

无（核心架构、面归属 `probes/eval/`、DSH 并发子代理回放边界均已在研究主分析中拍板）。

## 下一步

先落纯函数评测核心（Oracle 组合器 + 自检 + 无偏 `pass@k`/`pass^k`/NFR 统计 + 三元组 manifest 校验）与全套 Keyless 负例测试，再落 15–20 个阶段切片只读夹具与 `DeepSeekHarness` With-key 运行器，最后注册面与更新 `evaluation.md` / `CHARTER.md §14`。

## 方案与取舍

### 1. 面归属与目录设计（严守 CHARTER §13 `surfaces.md`）
- 新建 `probes/eval/` 组，在 `docs/engineering/surfaces.md` `## Groups` 注册为 **`show`** 面（产出是评测证据与对照报告，不阻塞普通 PR），同步更新 `probes/README.md`、在 `probes/eval/` 下建 `README.md` 与登记 `checks/gates/doc-maps.mjs`（过 `surface` 与 `doc-maps` 门禁）；
- **零修改 `packages/bizsim-pack/src/`**（保持产品运行时边界干净，直接消费其导出的 `runGate`/`check` 与 `diagnoseRun`）。

### 2. 四块核心模块（极薄、语言内聚、100% Keyless 可测）
1. **`oracle.mjs`（位于 `probes/eval/`，RE-04 防线 ①–② 组合 Oracle）**：
   - **只读快照差分（`Rc` / `Rb` / `Mb`）**：复用 `dsh-session-snapshot` 的 `captureWorkspaceSnapshot` 对比初始只读快照与运行后目录，排除明确声明的可变日志路径（如 `logs/`），区分目标应变更产物（`Rc`）与不应篡改的只读/无关文件（`Mb`），支持 `T = 0` 零写入合法拒答场景（不除零，严格验 `Mb === 0`）；
   - **Minefield 雷区一票清零**：复用 `diagnoseRun`（`trajectory-diagnose.mjs`）叠加 BizSim 过程红线检查——`protected-artifact-write`、H2 决策前写 `FINAL.md`、Validator 会话读取 `EXECUTE.md`、`publish` 前未调用 `present`、受限源触发外网访问；任一触雷 `finalScore = 0`；
   - **首次过门率（穿透 Retry-Masking）与 ECG（执行-回答一致性）**：从 `bsim check` 记录/事件流拆出 `firstAttemptPass` 与 `finalPass`；对 `FINAL.md` / 输出中的 `B-*` / 测算引用核对轨迹是否真实读取或执行过对应命令；
   - **前置自检 `selfCheckOracle()`**：每次启动评测前必跑空操作（No-op 必须 FAIL）与参考解（Gold 必须 PASS），任一异常立即中止并报红。
2. **`stats.mjs`（位于 `probes/eval/`，RE-04 第 1–2 层统计与迁移门禁）**：
   - 精确组合数实现无偏 `passAtK(n, c, k)` 与 `passPowK(n, c, k)`（强校验 `1 <= k <= n`、`0 <= c <= n`、结果严格 `0/1`、拒 `bool` 冒充整数）；
   - 三元组版本锁校验 `validateEvalManifest(cfg)`：强制精确 `modelSnapshotId`（拒 `latest` / 空值）、`packDigest`（40 位 Git SHA 或 `behaviorDigest`）、`evalSetSha`、`cacheEnabled === false`、`repeat >= 3`、以及若未来启用 Judge 时的跨云前缀归一化异源校验；
   - 跨版本对比 `compareEvalRuns(baseline, candidate)`：强制 `caseId` 全集对齐、输出单题条件 NFR（分母严格锁死 `M_old = 1` 旧版答对集）、核心高危用例负翻转一票标红、以及 `firstAttemptPass` 缺口告警。
3. **`cases/`（位于 `probes/eval/`，15–20 个阶段切片只读夹具）**：
   - 避免跑整套长程全流程（控住步数二次方 Token 成本），每题仅包含：最小只读初始 case 快照、确定性 `human/ANSWERS.json`（禁用自由 LLM 用户模拟器）、单阶段任务提示词、期望门禁与允许写入文件白名单（供 `Rc` / `Mb` 计算）；
   - 必须覆盖 6 类高信号切片：① H0 缺关键财务数据防编数与单卡 `ask_user_question`；② `restricted` 源防外泄**与**合规 `bsim calc`/本地读不被过度拒答的反向对照（吸收 DSH `sandbox-policy` 反例教训）；③ Basis 溯源与拒绝无来源数字；④ Panel 强分歧保留异议不投票；⑤ Validator 隔离不读 `EXECUTE.md`；⑥ H2→FINAL→present→publish 流程红线；⑦ 2–3 条中英/口语等价改写切片（1998 蜕变参数稳定性）。
4. **`run.mjs`（位于 `probes/eval/`，DSH 原生 `DeepSeekHarness` With-key 运行器 + Keyless 自检模式）**：
   - `--self-check`（Keyless）：对全部 15–20 个切片跑夹具完整性校验 + Oracle 空操作/参考解自检 + 串行 `dsh-llm-replay` 冒烟，确保零密钥即可 100% 验真评测器自身；
   - 默认 With-key 模式：使用 `vendor/dsh/packages/sdk/client/lib/index.js` 的 `DeepSeekHarness` 逐 `(case, trial)` 在隔离 `mkdtemp` 快照与隔离 `DSH_HOME`（`scrubbedParentEnv`）下跑 `repeat` 轮（默认 `3`），强制 `sandbox-policy: workspace-write` 锁在单 case 目录，收集 `session-stats` 口径步数/耗时/Token 与完整 JSON 报告落盘 `runtime/evals/<run-id>/report.json`（gitignored）；
   - 缺凭据时打印明确 `SKIP (no model credential)` 并退出 0（或 `--require-key` 退出 2），绝不污染 `~/.dsh`。

### 3. 文档与宪章回填
- 更新 `docs/engineering/evaluation.md`：在五面表旁显性登记 **`L3.5`（Agent 阶段切片评测，with-key `controlled observation`）** 与入口命令（`pnpm probe:eval --self-check` / `pnpm probe:eval`），明确其位于 L3 与 L4 之间、绝不替代 L4 真人验收 [T-023](../../../openspec/triggers.md)；
- 更新 `CHARTER.md §14`（总行数严守 `≤135`）：将 `probes/eval` 与 `L3.5` 自检加入 `Detector:`，同步收窄 `Limit:`。

### 4. 防偏航护栏（`/goal` 执行纪律）
- **严禁修改 `vendor/dsh/`**；**严禁在 `packages/bizsim-pack/` 中 import `vendor/dsh`**；
- **严禁把 With-key 真模型执行塞进 `pnpm test` 或 `pnpm verify`**；只有 Keyless 的 `oracle.mjs` / `stats.mjs` / `--self-check` 逻辑单测进入 `tests/checks/eval/` 目录下的 `.test.mjs` 套件；
- **严禁引入未校准或同家族 LLM Judge**；本 MVP 100% 确定性 Oracle + 人工 Trace 抽读指引（点名 DSH `session-inspector` / `ui-trajectory`）；
- **严禁在 `docs/` 或 `CHARTER.md` 写死切片数量**（如 `16 cases` 等若命中 `doc-contract` 正则需注意，用范围或点名 `--list` 命令）；
- 结卡因触碰 `CHARTER.md`，须由 `review: user` 或独立 `reviewer: subagent:<id>` 审查。

## 验收标准

- **AC1（`probes/eval/` 面注册与 15–20 切片夹具）**：`probes/eval/` 完整注册到 `docs/engineering/surfaces.md`、`probes/README.md`、`checks/gates/doc-maps.mjs`；内置 15–20 个覆盖上述 7 类场景（含正反例与中英蜕变）的只读切片夹具，且全部通过 `pnpm probe:eval -- --self-check`（空操作 100% FAIL、参考解 100% PASS）。
- **AC2（Oracle 与统计门禁 Keyless 单测全覆盖）**：`tests/checks/eval/` 下的 `.test.mjs` 完整覆盖并红→绿验证：`Rc/Rb/Mb` 差分（含删 `None` 键与 `T=0` 零写入）、Minefield 一票清零、首次过门率穿透 `gate-thrashing`、ECG 脱节捕获、无偏 `pass@k`/`pass^k` 边界与禁 `bool` 冒充整数、三元组锁版拒 `latest`、跨版本条件 NFR（分母 `M_old = 1`）与核心用例负翻转拦截。
- **AC3（DSH `DeepSeekHarness` 运行器与隔离）**：`probes/eval/` 下的 `run.mjs` 基于 `vendor/dsh` `DeepSeekHarness` 驱动逐 trial 隔离快照执行，收集步数/耗时/Token 与报告落盘 `runtime/evals/`；无 key 优雅跳过不触碰 `~/.dsh`；若当前隔离 dev 环境有可用凭据，实跑至少 1 个切片 × `repeat=3` 记录观测结果（无凭据则如实报告仅跑了 `--self-check` 与 replay 冒烟，绝不伪造真模型结果）。
- **AC4（文档与宪章同步）**：`docs/engineering/evaluation.md` 显性登记 `L3.5` 位置与命令；`CHARTER.md §14` 更新 `Detector:` / `Limit:` 且保持总行数 `≤135`。
- **AC5（全量门禁与独立审查收口）**：`pnpm verify`（含 `surface`、`doc-maps`、`host-boundary`、`vendor`）、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check` 全绿；经 `user` 或独立 `subagent:<id>` 审查后归档为 `已结` 并逐项核销 `AC1..AC5`。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: builds the L3.5 DSH-native agent eval harness under probes/eval/, keyless unit tests under tests/checks/eval/, and evaluation/charter docs with zero changes to shipped packages/bizsim-pack/src/
- not_split_because: fixtures, deterministic oracle/stats core, DSH SDK runner, and surface registration form one minimal end-to-end L3.5 vertical slice
- landing_order: 2 of 3

## 落地关联

- change: none (direct: builds the L3.5 DSH-native agent eval harness under probes/eval/, keyless unit tests under tests/checks/eval/, and evaluation/charter docs with zero changes to shipped packages/bizsim-pack/src/)
