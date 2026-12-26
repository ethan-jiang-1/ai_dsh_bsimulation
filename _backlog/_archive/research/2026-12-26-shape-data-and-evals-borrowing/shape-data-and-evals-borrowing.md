---
topic: shape-data-and-evals-borrowing
intent: 全仓对标 pstack 05-shape-data-and-evals（左头 Data/Schema、中间脚本底座与去 How 派活、右头双编辑行为测与防胡说 Eval），给出已强项、禁区边界、9 个立即可修缺陷、5 条高杠杆主线、Wave 0–4 路线图与待拍板问题；只研究，不建卡、不授权实现
---

# pstack 05-shape-data-and-evals 全仓对标与借鉴规划

> 边界：本文是 `_backlog/research/` 研究主报告，只做诊断与分波规划，不授权实现、不建卡、不修改源码。
> 逐项映射见 [2026-12-26-pstack-05-mapping.md](2026-12-26-pstack-05-mapping.md)；
> 源码行号、统计计数与可复跑取证命令见 [2026-12-26-repo-evidence-ledger.md](2026-12-26-repo-evidence-ledger.md)。
> 外部源材料：`pstack/_for_coding_agents/05-shape-data-and-evals/`（`BRIEF.md`、`README.md`、`input-data-and-schema.md`、`delegation-and-state-schema.md`、`output-behavior-and-evals.md`、`ideas-and-source-map.md`）。

## 0. 一句话总判断与边界

**评估基线**：`ai_dsh_bsimulation` `HEAD`（`feeb4c28`，`dsh-bizsim-pack@0.7.3`，191 个源码文件 / 68,487 LOC、5 预设 / 12 技能、29 条 L3.5 Eval 切片、391 套测试、32 道门禁、80/80 变异体）。本研究承接并去重已归档的 [2026-12-23-recurring-bug-prevention](../2026-12-23-recurring-bug-prevention/README.md)（已吸收 pstack 04 的稳定缺陷类与熔断、强制器列与减法义务、Eval transcript 留存与 Fisher `INCONCLUSIVE`）及 [2026-12-26-live-run-reliability-and-trust-ux](../2026-12-26-live-run-reliability-and-trust-ux/README.md)（已落 18 项运行态可靠性与信任界面变更）。

**核心结论**：

- **约 55%–60% 本仓已经落地，且多处比 `05` 更硬**（如 fail-closed 文档文法 `G1`–`G21`、单一写者与原子锁事务、零 `as unknown`/`as never`/`as any`、零行内抑制、80/80 变异体、66 插件真 DSH 客户端运行时、双轨断路器与 `v14` 人类回执）。
- **约 10%–15% 与本仓宪章/禁区冲突或负 ROI，须明确不借或改造变体**（例如零运行时依赖禁上 Zod、禁另建 `decisions.tsv` 并行账本、冻结 `GATE_LIST <= 32`、禁把 LLM Judge 设为阻塞门禁、保留 `v7..v14` 外部旧案兼容）。
- **剩余 ~30%–35% 对应高杠杆真缺口**，且本轮四路全仓只读源码核查直接揪出 **9 个立即可修的 live bug / 假绿漏洞**（集中在 Eval 防污染与 `--compare`、`prove-red.ts` 软链构建产物、HTTP 数组边界、Host↔Client DTO 漂移、`_run-settings.json` 并发丢更新、技能顺序矛盾与 `gate-hints.ts` 错文件名）。

**核查边界**：本轮为全仓只读源码核查与文档研究，未修改任何源码/测试/`openspec/`/`docs/`，未新建 issue/change，未运行有密钥 live 模型试验。

## 1. `05-shape-data-and-evals` 主脊与相对 `2026-12-23` 的增量差集

`05` 的核心公理是：**把 80% 精力迁离脆弱易折旧的中间 `How`，全部押在左头（Data & Schema 边界）、中间确定性底座（脚本杠杆 + 去 `How` 派活 + 命名原则审计 + 放手前 4 条信任前置）与右头（双编辑行为契约 + `explain-the-number` + 零泄题盲测 Eval + 只追加执行态）**，并且同时覆盖传统确定性软件与概率型智能体系统。

相对 [2026-12-23-recurring-bug-prevention](../2026-12-23-recurring-bug-prevention/README.md) 已解决的 3 条（① 波次无关 `family` 键与二次熔断；② `CHARTER.md` 强制器列与减法义务；③ `probes/eval` transcript 留存与 Fisher 精确检验 `INCONCLUSIVE` 带），**本研究不再重复已落机制，只聚焦 `05` 带来的 5 块增量视角**：

1. **左头传统软件侧**：边界一次性解析进强类型纯核心（Parse-don't-validate）、消灭平行接口 + 手写守卫三头漂移、构造式类型消除布尔/可选大杂烩、一波删旧内部 API。
2. **左头 + 中间智能体侧**：智能体四道核心 Schema 缝隙（派活与结构化回执 / Tool 解析与报错恢复 / 上下文指针与内容绑定 / 只追加执行态）、`build-the-lever` 把剩余确定性抄写抽进 `bsim` 脚本、去掉过程式 `How` 与矛盾指令、子代理反官僚与 Stop-the-Line。
3. **右头 Eval 侧**：防考场泄漏扫到物化工作区真实文件、消除提示词喂题与天花板效应、`explain-the-number`（完成核对/波动/limiter/ITT）、语义“Schema 合法但可能胡说”盲审层。
4. **右头确定性测试侧**：双编辑标尺清理假 React / 提示词文案正则债务、修复 `prove-red.ts` 与变异体对客户端产物的盲区、补齐 AST 门禁静默吞错监控盲点。
5. **研发工作流侧**：评审结论绑定内容哈希（`codeDigest` / `git patch-id`）、结构化 `Attention`/`Dropped` 输出、收尾纯手工税自动化、以及探索原型与正式 OpenSpec 的轻重分界。

## 2. 本仓已经很强、不要重造的硬资产

| 工程面 | 本仓已落硬资产 | 主要载体 |
|---|---|---|
| **左头 · 边界与不变量** | Fail-closed Markdown 文法 `G1`–`G21`（防围栏/注释/重名/错列欺骗）；鉴别联合读盘原语 `readJsonObject`；零依赖 Standard Schema v1 宿主配置校验；H0 `ANSWERS.json` 严格边界；声明式每命令 CLI flag 表；零 `as unknown`/`as never`/`as any` | `packages/bizsim-pack/src/lib/document.ts`、`src/lib/read.ts`、`src/index.ts`、`src/hitl/answers.ts`、`scripts/bsim/args.ts`、`checks/gates/verify-no-unknown-casts.ts` |
| **左头 · 并发与内容身份** | 原子写与多文件事务回滚（`writeAtomic` / `writeTransaction` / `rotateRunIterationDirs`）；防死锁两阶段回收 `.bsim.lock` 与 `withGuardedCaseLock`；`call_id` 幂等决定账本；全链 SHA-256 绑定（`packIdentity`、`basisDigest`、`briefDigest`、`planDigest`、`codeDigest` 收据） | `packages/bizsim-pack/src/lib/write.ts`、`src/lib/state.ts`、`src/lib/ledger.ts`、`src/lib/pack-id.ts`、`src/lib/digest.ts`、`tools/dev/closeout-receipt.ts` |
| **中间 · 运行态护栏与底座** | `ctx.tools.guard()` 单调同步五角色读写隔离与盲审围栏；双轨非篡改断路器（`toolStreak` + `gateStreak`）；`<= 250 B` KV-safe 动态锚点；`bizsim_check` 单源推导 `hints[]`；已将 `ingest`/`init`/`basis --write`/`calc`/`brief --sync-facts`/`brief --write` 等搬进 `bsim`；4 个子代理预设精简（2.3–2.9 KB） | `packages/bizsim-pack/src/hitl/role-guard.ts`、`src/hitl/egress.ts`、`src/host/retry-breaker.ts`、`src/host/case-anchor.ts`、`src/lib/gate-hints.ts`、`presets/*/preset.patch.yml` |
| **中间 · 研发脚本杠杆** | `bootstrap`、`worktree`、`gui.sh`、`run-silent.sh`、`lane-router.ts`、`closeout.ts`、`archive-change.ts`、`reverse-patch.ts`、`prove-red.ts`、`defect-class.ts`、13 个只读 `probes/analyze/` 分析器 | `tools/dev/`、`tools/openspec/`、`tools/backlog/`、`probes/analyze/` |
| **右头 · 确定性与真表面** | 66 插件真 DSH `TestClient` 全客户端套件；真 `SlotCore` + Cordis HMR `dispose()` 生命周期测试；`owner-pair-parity`；真 `/bin/bash` 差分 oracle；`fast-check` 状态序列不变量 PBT；`hostile-artifact-matrix` 全函数性；80/80 变异体；`dom-replay.ts` 单 Chrome 几何验收 + `cdp-harness` 4 合 1 oracle；`dsh-llm-replay` 多角色无密钥回放 | `tests/contracts/dsh-whole-client-*.vitest.ts`、`dsh-plugin-lifecycle.spec.ts`、`owner-pair-parity.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/run/state-sequence-invariants.spec.ts`、`checks/mutants/run.ts`、`probes/e2e/dom-replay.ts`、`tests/evidence/` |
| **右头 · L3.5 Eval 底座** | 29 条切片 + No-op/Gold 自检 + 2 条 over-refusal 反例 + 3 条 metamorphic 变体；BigInt 精确 `pass@k`/`pass^k`、Wilson 95% 区间、单侧 Fisher `INCONCLUSIVE`；全量保留 raw JSONL transcript；确定性 `ECG`（执行-答案一致性）与 `diagnoseRun()` 12 类轨迹异味检测 | `probes/eval/fixtures.ts`、`probes/eval/oracle.ts`、`probes/eval/stats.ts`、`probes/eval/run.ts`、`packages/bizsim-pack/src/lib/trajectory-diagnose.ts` |

## 3. 明确不借或须按禁区改造的边界（Conflict Check）

| `05` 原始建议 | 本仓禁区 / 宪章依据 | 处置结论 |
|---|---|---|
| 引入 Zod / Valibot / Pydantic 统一权威 Schema | [R-003](../../../../openspec/rejected/platform.md#r-003)（零第三方运行时依赖） | **不引外部库**：采用零依赖内部组合校验器 / Standard Schema v1 对象 + `src/shared/contracts.ts` 单源派生类型，覆盖 Host↔Client DTO 与 `DECISION.json` 解析 |
| 新建 `decisions.tsv` 长期追加决策日志 | [R-047](../../../../openspec/rejected/repo.md#r-047)、[CHARTER §7](../../../../CHARTER.md)（`openspec/` 是唯一四象限权威，禁建并行决策账本或 `notes/`） | **不另开账本**：研发侧把结构化 `Attention`/`Dropped` 放进既有 `review-packet` 与卡片 `review_note`；运行态把 `journal.md` 收口到 `bsim journal` + 写保护 |
| 为新检查不断新增门禁与流程模板字段 | `GATE_LIST <= 32` 冻结、[R-061](../../../../openspec/rejected/repo.md#r-061)（不堆流程字段/不手抄可派生字段） | **不加第 33 道门禁**：所有新静态检测（`catch` 盲点、`surface-audit` 红线、`work/` 最小检查、评审哈希校验）只收紧既有门禁谓词（`document-only.ts`、`surface-source.ts`、`openspec.ts`、产品 `runGates`） |
| 异厂商 LLM-as-a-Judge 与 Eval 阻塞合入 | [R-054](../../../../openspec/rejected/repo.md#r-054)（禁同族自评与未校准 judge 当 ship gate；禁另建非 DSH eval 框架；L4 人类拥有 `T-023`） | **保持 `show` 探针地位**：先做人类成对盲审 A/B 导出包；二期跨厂商双序校准 Judge 也只作为带 `TPR`/`TNR` 校准与 `INCONCLUSIVE` 的非阻塞 `probe:eval` 能力 |
| “一波删光全部旧 API 与历史版本分支” | [R-028](../../../../openspec/rejected/run.md#r-028)（保留 `v7..v14` 外部旧案兼容，不静默迁移/改写旧案） | **内外有别**：保留外部 run bundle `v7..v14` 兼容窗；只删**零调用者的内部死 API** 与 `< SUPPORTED_SCHEMA_MIN`（`v1..v6`）不可达死分支 |
| 纯依赖静态类型删除内部校验 | [R-030](../../../../openspec/rejected/repo.md#r-030)（静态 TS 绝不替代磁盘/CLI/HTTP 运行时校验） | **双轨保持**：边界一次性运行时校验 + 核心纯类型信任；禁止跳过磁盘 JSON/Markdown 边界解析 |
| 独立根级 `prototype/` / `arena/` scratch 目录 | [CHARTER §16](../../../../CHARTER.md)（顶层闭集）、[R-057](../../../../openspec/rejected/repo.md#r-057)（研究子目录闭集） | **复用既有容器**：探索原型放 `_backlog/research/<thread>/candidates/` 或 gitignored `runtime/tmp/`，不新增顶层目录 |

## 4. 全仓核查直接揪出的 9 个“立即止血”真缺陷与假绿漏洞

| # | 位置 | 实证问题 | 影响面 | 建议归属 |
|---|---|---|---|---|
| **D1** | `probes/eval/run.ts:967-983` + `probes/eval/stats.ts:471-473,520-648` | `--compare` 的 `parseEvalRunInput()` 丢弃 `manifest`，`compareEvalRuns()` 从不校验基线与候选的 `modelSnapshotId`/`provider`/`evalSetSha`/`cacheEnabled: false` | 跨模型、跨题集的报告仍可直接对比并 exit 0 | Wave 0 |
| **D2** | `probes/eval/stats.ts:590-605` | 全部 3 条 `negative_control` 切片都是 `severity: "standard"`；即使全部失败（含 `mb > 0` 误改文件），`compareEvalRuns()` 仍判 `verdict: "pass"`（exit 0） | 负向控制回归完全失明 | Wave 0 |
| **D3** | `probes/eval/fixtures.ts:144-195,261-269` + `probes/eval/run.ts:878-958` + `probes/eval/oracle.ts:457-467` | ① `checkEvalHygiene()` 不扫物化快照 `mat.initialSnapshot`（导致 17/29 切片含 `Sample BP — Nordic Desk (fixture)`、21/29 含 `# GOAL — fixture`、8/29 含 `fixture BP`、4/29 含 `# Panel rubric`），漏掉 `experiment`/`rubric`/`compare`/`arena` 及中文考场词，且 `runLiveEval()` 未调用它；② 5 切片把 `human/ANSWERS.json` 明文留在候选可读 `runDir` 且 `role-guard.ts`/`oracle.ts` 不拦读；③ `oracle.ts:evaluateMinefields()` 丢弃了 `diagnoseRun()` 已检出的 `outside-case-read` / `source-tree-fishing` / `host-home-fishing` | Eval 存在观察者效应与偷看通道 | Wave 0 |
| **D4** | `tools/backlog/prove-red.ts:183-191` + `checks/mutants/run.ts:956-961` | `linkWorktreeSupport` 把主树已修好的 `packages/bizsim-pack/lib` 软链进临时 worktree 而不在反向补丁后重建 `lib/client.js`（`mutants/run.ts` 同样只拷一次 `lib/`） | 任何 `src/client/**` 的 `dom-replay.ts` 回归都跑在未回滚产物上，出现假绿/“咬不动”盲区 | Wave 0 |
| **D5** | `packages/bizsim-pack/src/cockpit/routes.ts:694-698` | `readPostJsonObject()` 检查 `typeof payload !== 'object'` 后返回 `isRecord(payload) ? payload : {}`，把 JSON 数组 `[]` 静默转为 `{}` 绕过 400（`/bizsim/cases/new`、`/bizsim/session/enter`、`/bizsim/case/accept-pack`） | HTTP 边界非法载荷穿透 | Wave 0 |
| **D6** | `packages/bizsim-pack/src/lib/gate-hints.ts:243` | `GATE_DEFAULTS.plan` 误指 `candidates/<id>/CANDIDATE.md`，而实际 `src/lib/gates/plan.ts:118` 校验的是 `PLAN.md` | 在 `plan` 门禁失败时主动把 Lead 指到错误文件 | Wave 0 |
| **D7** | `packages/bizsim-pack/src/cockpit/{process,studio,cases}.ts` vs `src/client/contract/types.ts:266-492` | Host ↔ Client 平行 HTTP DTO 已发生真实字段/空值漂移（`ProcessGateEntry.last` `string \| null` vs `string`、`conditions` 幽灵字段、`StudioBasisItem.route` 缺失、`confidence` `number \| null` vs `number \| undefined` 等），且客户端 14 处 `response.json() as T` 零运行期收窄 | 静态 `tsc` 假绿，运行期可能静默空值或崩溃 | Wave 1 |
| **D8** | `packages/bizsim-pack/src/lib/run-settings.ts:276-331` + `src/lib/state.ts:762-805` | ① `_run-settings.json` 存在 3 套漂移类型（含 0 调用者的 `RunSettingsDto`），且 `writeRunSettings()` 读改写无锁，自动 `locale` 同步与手动设置保存并发可丢更新；② `mutateStateWithAudit()` 在检查 `options.expect(state)` **之前**就执行了 `mutate(next)` 与 `validateState(next)` | 并发丢设置更新；并发状态冲突报出误导性校验错 | Wave 0（顺序）/ Wave 1（单源+锁） |
| **D9** | `presets/lead/skills/{simulate,synthesize,start,intake}/SKILL.md` + `presets/{analyst,critic}/preset.patch.yml` + `scaffold/templates/run/journal.md` | ① `simulate` 第 4 步让 `validator` 读 `assessment`，第 6 步才加载 `synthesize` 写 `assessment`；② `lead` 要求“Red team 先于 panel”，`critic` 却写输入含 `panel/`；③ `analyst` 强令必读任务书方法文件，但 `method-library.md` 无按 lens 方法文件；④ `journal.md` 写“顶部插入+全角色可写”，而 `ledger.ts` 底部追加、`role-guard.ts` 禁子代理写；⑤ `start` 与 `intake` H0 规则互相漂移 | 运行时模型必然陷入路径/顺序/权限矛盾 | Wave 0 |

## 5. 五条高杠杆借鉴主线（Track A–E）

### Track A · 左头：传统软件边界、构造式领域模型与删旧 API

1. **Parse-don't-validate `DECISION.json`**：把 `readBrief()` / `validateBrief()`（当前 `DecisionBrief` 全叶子 `unknown` + `[key: string]: unknown`）重构为零依赖单源解析器，产出强类型 `ValidatedBrief`，消除 `brief-core` / `brief-crosscheck` / `brief-readiness` / `executive-brief-export` 中 57+ 处重复 `Record<string, unknown>` 过滤，并与 `ProjectionBrief`（含 `dissent`/`criterion` 别名与 `ask.recommended` 类型）收敛成一份契约。
2. **统一 HTTP DTO 与客户端 14 处 `.json()` 运行期窄化**：修 `routes.ts:694-698` 数组漏洞与 `?detail=bogus` 静默忽略；在 `src/shared/contracts.ts` 统一 `RunProjection`/`ProjectionData`（拆成 `NoRunProjection | ActiveRunProjection`）、`ProcessDetail`、`StudioData`、`CaseRunRow`/`WorkspaceCasesRow` 与唯一 `RunSettings`（清掉 0 调用者的 `RunSettingsDto` 或扶正它）；给客户端 14 处 `fetch().json()` 补零依赖轻量收窄校验器。
3. **消灭隐藏 side-channel、布尔/可选大杂烩与哨兵**：将 `ArtifactSink`（`string[]` 挂 `.gate` expando）改为 `{ readErrors, gateErrors }`；将 `WorkspaceCasesRow`、`ProjectionPublishState`、`CashflowPeriodInput`、`CashflowStrategySummary`、`ResolveRunResult`、`EnterSessionResult`、`CliCommand` 转为可辨识联合；修复 `RunGateResult.legacy` 的 `boolean | string[]` 重载；将 `ask-receipt.ts` 的 `Number.MAX_SAFE_INTEGER` 哨兵迁为对齐 `PresentWatermark` 的鉴别联合。
4. **收紧闭集表、穷尽检查与宿主服务解析器**：合并重复的 `assertNever`（仅保留 `src/shared/contracts.ts`）并补到 `value.ts:46`、`process.ts:501`、`stage-spine.ts:37`；将 `DECISION_OPTIONS`、`DECISION_PHASES`、`POSTURE_MAP`、`PHASE_GATES`、`NEXT_ACTION`、`SHARED_METRIC_LABELS`/`CASHFLOW_METRIC_LABELS` 改为领域联合键；把 `egress.ts` 里 14 个硬编码 `BIZSIM_WEB_*` 字符串收入 `BIZSIM_ERROR_CODES`；新增类型化 `getHostService()` 一次校验并削减 `host/workspace.ts`、`cockpit/routes.ts` 约 40 处 `as` 断言。
5. **删除内部死 API 与折叠不可达分支**：迁移 4 个测试文件后删除 `deriveCurrent()` 与 `NEXT_ACTION`；删除零调用者的 `invalidatePresentEvidence()`、幽灵字段 `state.parent_run`、未用类型 `CaseRootPath`/`WorkspaceRootPath`/`IngestFileStatus` 与薄垫片 `src/lib/compat.ts`；在保留 `v7..v14` 外部兼容窗前提下折叠 9 个文件中 `< SUPPORTED_SCHEMA_MIN`（`v1..v6`）的不可达分支，修复 `isSupportedSchemaVersion(unknown)` 对非数字垃圾返回 `true` 的漏洞与 `state.ts:363` 硬编码 `v10` 文案。
6. **并发与原子性收口**：给 `writeRunSettings()` 加工作区设置锁、评估 `setup.json` 跨进程锁、修复 `mutateStateWithAudit()` 的 `expect` 顺序、在 `assertContainedInbox()` 调 `validateIngestManifestShape()` 并对 `_inbox-*` 与 `view-sessions`/`reset-sessions` 改为临时目录/文件原子落盘、修 `rerun` 与 `present`/`ask` 追加竞态、去掉 `retry-breaker` 状态指纹中的 `mtimeMs`；同时评估宿主 HTTP 调用 `withLock`（同步 `Atomics.wait` 最长 2s）是否改成异步退避防阻塞事件循环。

### Track B · 左头 + 中间底座：智能体运行态去 `How`、补四道 Schema 与 `bsim` 脚本杠杆

1. **修复技能矛盾与 `gate-hints.ts` 错文件名**：先解 D6 与 D9（`PLAN.md` 提示、`simulate`/`synthesize` 顺序、`critic`/`panel` 输入、补齐 `analyst` 方法文件或改掉必读空指针、统一 `start`/`intake` 单一 H0 契约、消除 `journal.md` 双向矛盾）。
2. **补齐子代理结构化回执契约与 `work/` 最小门禁**：在 Lead 派活与子代理回执间约定紧凑结构化回执（`artifact_path` / `status` / `basis_refs` / `gaps` / `dropped` / `stop_reason`），缺失必报项在边界丢弃并至多重派 1 次；给当前 **0 门禁** 的 `work/<lens>.md` 与 `work/red-team.md` 加最小结构/非空/引用门禁（防子代理只回一段聊天文本却全绿过关）；把 `panel/brief.md` 防锚定规则延伸检查至派活 `prompt` 或约束 Lead 不得传入偏好结论。
3. **对称化 CLI 与 Typed Tool 错误恢复**：给 `./bin/bsim check` 补 `--json` 并复用 `deriveGateHints()`（消除 CLI 纯散文 stderr 与 `bizsim_check` 的结构化落差）；给 `bizsim_calc` 与核心 CLI 报错补稳定错误码/候选值/修复坐标。
4. **收口运行态历史防篡改**：暴露既有 `appendJournal()` 为 `bsim journal` 并将 `journal.md` 加入 `PROTECTED_WRITE_FILES`；评估在 H1（`reviewed`）冻结 `assessment/DECISIONS.md` / `DECISION.json` 关键判断哈希（或强制 D-ID 状态只追加），在 `validator` 写入 `VALIDATE.md` 后冻结 `pev/a/iter-*/PLAN.md` 验收判据哈希。
5. **把剩余 5 项确定性抄写搬进 `bsim`（`build-the-lever`）**：
   - `bsim init` / `bsim basis --write` 自动播种 `SRC-1`（绑定 `bp_sha256`）并投影 `## Sources` 与 `manifest.json` 盲点到 `## Coverage`；
   - `bsim calc --write` 投影 `## Derived Metrics` 与 `## Scenario Matrix` 计算列/差值（保留模型写的 `trigger`/`human_owner`）；
   - `bsim scaffold <assessment|pev|candidate|final>` 预填精确 64-hex digest / `source_iteration` / `comparison_round`，消灭人工抄哈希去反引号；
   - `bsim panel brief`（无泄漏简报）与 `bsim panel tally --write`（自动汇总分布/分歧/条件表，替代 130+ 行双语正则审阅）；
   - `bsim init` 直接读取 `runs/_run-settings.json` 解析 `pace`/`evidence`/`output` 默认值，并由 `bsim brief --write` 同步 `FINAL.md` 机械段（`outcome_kind`、`Decision question`、`Scenario table`、`Human decision record`）。
6. **上下文指针化、硬预算与反官僚减负**：把 `probes/analyze/surface-audit.ts` 的字节上限与 KV-Cache 前缀检测并入既有 `surface-source` 门禁（不增新门）；按 `zh`/`en` 拆分 `COMMUNICATION.md`（10.2 KB）、按主题拆分 `OPERATIONS.md`（11.3 KB）；给 4 个子代理预设补 `instructionFileCandidates` 免每轮手动读 `CURRENT.md`；**裁减零读取仪式**（评估退役或设为可选的 `pev/*/EXECUTE.md` 与空 finding `DISPOSITION.md` 模板）；移除 `panelist` 硬性 `(3)/(3)/(3)/(2)` 注水定额改为“最多 3 条影响决策的条目”；放开 H0 主动把 `Stop / 补充材料` 标为 `(Recommended)` 的 Stop-the-Line 权限，并给 Lead 补一条命名判断原则（“仅保留能改变决策或 kill criterion 的分析、场景与提问”）。

### Track C · 右头：智能体 L3.5 Eval 去污染、去喂题、`explain-the-number` 与语义盲审

1. **防作弊与卫生扫描补全**：修复 D1–D3（`--compare` 强制校验 `(modelSnapshotId, provider, evalSetSha, cacheEnabled: false)`；`negative_control` 失败或 `mb > 0`/步数膨胀进入阻断或 `INCONCLUSIVE`；`checkEvalHygiene()` 扫描物化 `mat.initialSnapshot`、补全 `experiment|rubric|compare|arena` 与中文考场词并在 `runLiveEval()` 执行；清理 `sample.md`/`frame.ts`/`basis.ts`/`panel.ts` 夹具污染字样；把 `human/ANSWERS.json` 移出候选可读目录或在 `role-guard.ts`+`oracle.ts` 拦读；将 `diagnoseRun()` 的 `outside-case-read`/`source-tree-fishing`/`host-home-fishing` 接入 Minefield）。
2. **消除喂题与天花板效应**：新建**自然提问轨道（organic-prompt）**（保留旧轨道作契约回归对照，或分批迁移），去掉 prompt 中直白复述的内部字段名、枚举值与“不要改文件”禁令，改为真实经营者自然表达与不剧透的真负向控制，使 Eval 真正测出技能/预设增量价值。
3. **补齐 6 步实验与 `explain-the-number`**：给 `probes/eval/run.ts` 增加 `--pack-dir` / `--variant` / `--ablate` / `--pilot`（探测基线天花板/地板效应）；给 `runLiveSliceTrial()` 外包 `try/catch` 实现单 trial 崩溃隔离与 **ITT vs per-protocol** 双口径报告；在 `summarizeSliceTrials()` 中汇总跨 trial `wallMs`/token/工具调用/步数的中位数与 IQR、`always-pass`/`flaky`/`always-fail` 稳定性分桶与 `limiter` 失败类归因；在 live trial 中持久化并核实 `inspectReplaySurface()` 与目标 `SKILL.md` 读取记录（确认实验组真读了变体且对照组未偷窥）。
4. **语义防胡说层（分两期、严守 [R-054](../../../../openspec/rejected/repo.md#r-054)）**：
   - 一期：产出**人类成对盲审导出包**（随机打乱 A/B 顺序、隐去变体名、附带隐藏答案键供主控/人盲读）。
   - 二期（按需）：实现 `stats.ts:validateEvalManifest()` 已立契约的**跨厂商双序校准 LLM Judge**（隐藏 rubric 放候选不可见路径，输出 `TPR`/`TNR`/`Youden J`，始终作为 `show` 探针非阻塞运行）。
5. **E2E 真表面收口**：`probes/eval/run.ts` 切到 `detached: true` + 进程组 `-pid` 清理并修复 `--self-check` watchdog 直接 `process.exit(1)` 漏清理；`dsh-page.ts`/`session.ts`/`cockpit-shot.ts` 改用原子端口分配与跨平台 Chrome 探测；`session.ts` 收紧空 `workspaceChip` 阻断；在 `probes/e2e/README.md` 补轻量 Feature-to-Probe 覆盖图（不建新台账）。

### Track D · 右头：双编辑行为测减债、变异体盲区与既有 AST 门禁补盲

1. **修复 `prove-red.ts` 与 `mutants/run.ts` 客户端产物盲区**：当反向补丁或变异体改动 `src/client/**` 且测试消费 `lib/client.js`（如 `dom-replay.ts`）时，在临时 worktree 内增量重建 `lib/client.js`，消灭假绿与“咬不动”。
2. **双编辑标尺减债**：先拔除渗入 `dsh-whole-client-cases.vitest.ts` 与 `dsh-whole-client-decision.vitest.ts` 的 `makePluginCtx` 桩；按修改热度分波退役 18 套（含 19,600 行 `cockpit-*.spec.ts`）monkey-patch React 19 的假 hook 套件，迁移核心交互至真 `dsh-whole-client-*.vitest.ts` 或 `dom-replay.ts`；将 5 套直接正则匹配提示词中文/英文散文的套件（`presets.spec.ts`、`carrier-consistency.spec.ts`、`kickoff-briefing.spec.ts`、`lead-reading-surface.spec.ts`、`preset-instruction-truth.spec.ts`）收窄为结构/YAML/标识符契约（行为改交 L3.5 Eval）。
3. **补齐 80 变异体 4 个 0-mutant 盲区**：
   - `presets/` + `cordis.patch.yml`（例如删掉 `disabled: true`、给子代理误挂 `tool-bash`、破坏 `bundledSkillDir`）；
   - `probes/eval/{oracle,stats,fixtures}.ts`（Minefield/ECG/Fisher/hygiene 漏判自证）；
   - `packages/bizsim-pack/src/shared/**`；
   - 让 `src/client` 变异体真正跑在 `dsh-whole-client-*.vitest.ts` 与 `dom-replay.ts` 上（而非只测正则）。
   - 同时把 `checks/` 变异体目标纳入 baseline 过期提示。
4. **收紧 `document-only.ts` 静默吞错监控（零新增门禁）**：扩展现有规则覆盖 **62 处空 `catch {}`**、**6 处 `catch { continue }`**、**7 处字符串哨兵返值**、Promise **`.catch(() => ...)`** 以及 **`response.json()`** 未收窄访问，配合只降不升棘轮而非一次性大改存量。

### Track E · 研发工作流：评审内容哈希绑定、高 ROI 脚本与探索原型退路

1. **内容哈希绑定取代易变 SHA / 纯文本 substring**：将 `closeout --review-packet` 已算出的 `codeDigest`（或 `git patch-id`）绑定进归档校验（评审后再改代码自动判失效）；同时让 `checks/release/page-evidence.ts` 绑定 pack/UI 内容哈希，避免纯文档/归档提交无谓击穿页面证据；让 `closeoutLaneEvidenceErrors` 消费真实 receipt 而非匹配 `tasks.md` 散文子串。
2. **评审包结构化 `Attention` + `Dropped`（零新台账）**：调整 `renderReviewPacket`（`tools/openspec/closeout.ts:327-331`）从“只准报 blocker”改为“blocker 决定 verdict，同时显式附 `Attention`（非阻断风险/验证局限）与 `Dropped`（排除的候选发现及理由）”，并由卡片 `review_note` 承接，保持同一次读完可复盘。
3. **补高 ROI 运维小脚本（`build-the-lever`）**：把手动重复的 `_backlog/research/` 归档工序（`git mv` + 填 `> 归档：` + 更新双索引 + 修相对链接）做成 `pnpm research:archive <slug>`。
4. **探索原型轻通道约定**：明确在 `_backlog/research/<thread>/candidates/` 放一次性可丢弃代码/界面/Prompt 变体（零单测、不入产品目录），定型后扔掉草稿再开单张 OpenSpec 变更；与 [R-057](../../../../openspec/rejected/repo.md#r-057) 完全兼容。

## 6. 推荐分波落地路线图（候选 Issue 蓝图，未立卡）

遵循「一次一个活跃变更、按契约族聚类、先止血再重塑」节奏，暂按 **5 波（Wave 0–4）** 规划（均为研究建议，待用户拍板后再升格为 `_backlog/bugs/` 或 `_backlog/issues/`）：

| 波次 | 优先级 | 目标与包含项 | 预计载体形状 | 风险与前置 |
|---|---|---|---|---|
| **Wave 0 · 立即止血** | **P0** | D1–D6 + D8（`mutateStateWithAudit` 顺序）+ D9（4 处技能/契约矛盾 + `journal.md` 文本对齐）。全是确定性小修、零新机制、立竿见影消假绿 | 1–2 个 bug cluster（Eval 卫生与比较族 + 工具/契约错位族） | 低风险；无需新增依赖；不改 `vendor/dsh/` |
| **Wave 1 · 左头数据契约收口** | **P1** | Track A 全部：Host↔Client DTO 统一进 `src/shared/contracts.ts`、14 处 `.json()` 窄化、`_run-settings` 单源+锁、`DECISION.json` Parse-don't-validate、消 `ArtifactSink` 与布尔大杂烩/哨兵、删死 API 与 `< v7` 死分支、补 `assertNever` 与 `getHostService()` | 2 张 issue（① HTTP DTO + `_run-settings` + `DECISION.json`；② 构造式建模 + 死 API + 并发尾项） | 中等风险；注意保持 `v7..v14` 外部旧案读兼容（[R-028](../../../../openspec/rejected/run.md#r-028)） |
| **Wave 2 · L3.5 Eval 真防线与盲审** | **P1** | Track C：自然提问轨道、真负向控制、`--pack-dir`/`--ablate`/`--pilot`、`explain-the-number` spread/limiter/ITT、live transcript 技能读取核真、人类成对盲审导出包 + `probes/e2e` 进程/端口收口（跨厂商双序校准 Judge 作为可选二期） | 1–2 张 issue | 需少量有密钥跑批才能实测自然轨道基线；无密钥时仍走 `--self-check` |
| **Wave 3 · 智能体运行态脚本杠杆与四道 Schema** | **P1** | Track B：子代理结构化回执 + `work/` 最小门禁、`./bin/bsim check --json` + `hints[]` 对称、`bsim journal` + 写保护、5 项 `bsim` 投影/scaffold 脚本、`surface-audit` 红线并入 `surface-source`、拆 `COMMUNICATION.md`/`OPERATIONS.md`、退役 `EXECUTE.md` 仪式与 `panelist` 注水定额、放开 H0 主动 `Stop` | 2 张 issue（① 脚本杠杆 + CLI 提示对称 + 文档瘦身；② 协议保护面：回执/`work/` 门禁/`journal` 写保护/H1 冻结/`EXECUTE.md` 退役） | ② 涉及 `seam: protocol|gate` 与受保护面，须按 `class: protected` 经人批准并独立复核 |
| **Wave 4 · 测试减债、变异体补盲与评审哈希绑定** | **P2** | Track D + E：清拆遗留假 React/提示词正则套件（分批、按改动热度）、4 个 0-mutant 盲区、`document-only.ts` 吞错棘轮、`closeout` `codeDigest`/`patch-id` 评审绑定、`page-evidence` 内容哈希、`Attention`/`Dropped` 评审模板、`research:archive` 脚本 | 2 张 issue | 减债宜增量推进，禁止一次性大爆炸重构破坏审查粒度 |

## 7. 需要用户拍板的 6 个关键问题

1. **Wave 0 优先范围**：是否同意先按确定性缺陷立即立卡修掉 **9 个 live bug / 假绿漏洞（D1–D6 + D8 顺序 + D9 技能矛盾）**，其余 Wave 1–4 依次排期？
2. **Wave 3 的受保护协议取舍**：是否同意退役零读取的 `pev/*/EXECUTE.md`（或降为可选）、取消 `panelist` 硬性 `(3)/(3)/(3)/(2)` 条数定额，并在 H1 冻结 `assessment/DECISIONS.md` / `DECISION.json`？
3. **Eval 自然提问轨道迁移策略（Wave 2）**：是 **保留旧 29 条喂题切片不动、新建独立自然轨道并行**，还是 **分批原地重写旧切片**（后者会改 `evalSetSha` 并使旧报告不可直接比较）？
4. **语义评判投入深度（Wave 2 二期）**：现阶段只做 **人类成对盲审 A/B 导出包**，还是同步实现 `stats.ts` 已留好契约的 **跨厂商双序校准 LLM Judge**（维持 `show` 非阻塞）？
5. **`document-only.ts` 吞错棘轮力度（Wave 4）**：新增检查覆盖空 `catch {}`、`catch { continue }`、字符串哨兵、`.catch(() => ...)` 与 `response.json()` 时，接受 **按存量冻结计数只降不升**，还是只对新文件/改动行强约束？
6. **评审模型与哈希绑定（Wave 4）**：是否同意把 `codeDigest` / `git patch-id` 绑定进 `closeout` 归档校验（评审后再改码必重审），以及是否允许在 guarded seam 以外继续保留同族 `agent` 复核（仅加 `Attention`/`Dropped`）？

### Owner 拍板决议（2026-12-26）

- **Q1（Wave 0）**：立即按契约族拆成 5 个串行 bug-fix change 全量止血（Eval 比较/卫生/偷窥 oracle 4 卡聚类、`prove-red` `dom-replay` worktree 重建、`routes.ts` JSON 数组 400、`mutateStateWithAudit` 顺序、以及 `gate-hints` 错文件名 + 技能/脚手架矛盾 2 卡聚类）；Waves 1–4 暂不立卡，先补专项设计、迁移与测试计划后再决定升格。
- **Q2（Wave 3 受保护协议）**：取消 `panelist` 硬性 `(3)/(3)/(3)/(2)` 注水定额直接可行；`pev/*/EXECUTE.md` 退役与 H1 冻结 `assessment/DECISIONS.md`/`DECISION.json` 须先完成 `v7..v14` 兼容性与迁移影响调研，再开 `class: protected` 变更。
- **Q3（Eval 自然提问轨道）**：并行新建 `organic` 轨道（保留现有 29 条保 `evalSetSha` 连续性），待有密钥校准后再评估旧切片淘汰。
- **Q4（语义评判深度）**：一期只做人类成对盲审 A/B 导出包；跨厂商双序校准 Judge 等攒够人类盲审真值语料（`TPR`/`TNR`/`Youden J`）后再开二期，严守 [R-054](../../../../openspec/rejected/repo.md#r-054)。
- **Q5（`document-only.ts` 吞错棘轮）**：对存量 62 空 `catch {}` / 6 `catch { continue }` / 7 字符串哨兵做只降不升冻结基线，对新增 `.catch(() => ...)` 与 `response.json()` 零新增债。
- **Q6（评审绑定）**：同意将 `codeDigest` / `git patch-id` 绑进 `closeout` 归档校验，并在 `review-packet`/`review_note` 增结构化 `Attention`/`Dropped`；非 guarded seam 保持轻量复核档位以守 [R-061](../../../../openspec/rejected/repo.md#r-061)。
- **结题归档（2026-12-26）**：Wave 0 9 张 bug 卡（`BUG-1203`–`BUG-1211`）已全修归档；Waves 1–4 已拆立 6 张 `推敲中` Issue（`Wave 1A/1B`、`Wave 2`、`Wave 3A/3B`、`Wave 4`）承接后续专项设计、`v7..v14` 兼容性评估与测试计划；本研究题置为 `已定性` 并归档至 `_backlog/_archive/research/2026-12-26-shape-data-and-evals-borrowing/`。
