---
topic: shape-data-and-evals-borrowing
intent: 将 pstack 05-shape-data-and-evals 五份正文的核心机制逐条映射到 ai_dsh_bsimulation（HEAD feeb4c28）既有资产，标注判定口径、差距/禁区依据与归属主线
---

# pstack 05-shape-data-and-evals × 本仓资产逐条映射矩阵

> 判定口径：**已有更强** = 本仓已有且机制更严/更完整；**部分已有** = 方向一致但存在具体缺口或漂移；**真缺口** = 本仓尚未覆盖且收益明确；**冲突不借** = 与本仓宪章/`R-NNN` 冲突或负 ROI，须不借或改造变体。
> 外部源材料：`pstack/_for_coding_agents/05-shape-data-and-evals/`。本矩阵只做映射判定，不授权实现。

## 1. 左头：传统软件数据建模与短视 Agent 公理

| 05 来源章节与机制 | 本仓既有资产（主要载体） | 判定 | 实证差距或禁区依据 | 归属主线 |
|---|---|---|---|---|
| `BRIEF` / `input-data`: 短视 Agent 投毒公理（只看单文件即对全仓对） | `CHARTER.md`、`openspec/rejected/`、`checks/gates/document-only.ts`、`checks/gates/verify-client-domain-graph.ts` | 部分已有 | 架构禁区与 AST 门禁强，但 `src/cockpit/` ↔ `src/client/contract/types.ts` 与 `RunSettings` 三重平行类型会误导后续 Agent 抄错样本 | Track A |
| `input-data`: 一波迁清并删旧内部 API（`migrate-callers-then-delete-legacy-apis`） | `openspec/methods/bug-fix.md`（删副本/上收唯一入口/消哨兵） | 部分已有 | 外部 `v7..v14` 兼容按 [R-028](../../../../openspec/rejected/run.md#r-028) 保留；内部仍留 `deriveCurrent()`、`invalidatePresentEvidence()`、`RunSettingsDto`、`state.parent_run`、`compat.ts` 及 `< v7` 不可达分支 | Track A |
| `input-data`: 守卫合法性判据（`fix-root-causes`，不吞非法态） | `checks/gates/document-only.ts`（`no-silent-error-collapse`）、`src/lib/read.ts` | 部分已有 | AST 门禁漏过 62 处空 `catch {}`、6 处 `catch { continue }`、7 处字符串哨兵与全部 Promise `.catch(() => ...)`；`brief-readiness.ts:106`/`ledger.ts:204`/`gates/panel.ts:390` 吞掉 `readState` 损坏 | Track A / D |
| `input-data`: 派码前先拍定 `named data shape`（两方案三硬尺） | `openspec/methods/issues-to-openspec.md`、`design.md` | 已有更强 | 已有 `design.md` + 备选淘汰 + `openspec/rejected/` 三检准入 | — |
| `input-data`: 边界两问切出薄壳 + 纯核心 | `src/shared/`（零 Node 纯核心）、`src/lib/document.ts`、`src/lib/read.ts`、`scripts/bsim/args.ts` | 部分已有 | `src/lib/brief-core.ts`、`src/cockpit/routes.ts` 与 14 处客户端 `fetch().json()` 未在边界完成一次性窄化，`Record<string, unknown>` 276 处漏进核心 | Track A |
| `input-data`: 权威 Schema 单源派生（消灭三头漂移） | `src/index.ts`（Standard Schema v1）、`src/shared/contracts.ts` | 冲突不借（外部库）/ 真缺口（零依赖单源） | [R-003](../../../../openspec/rejected/platform.md#r-003) 禁引 Zod；须用零依赖组合器/同源 DTO 消除 `DECISION.json`、`RunSettings`、`ProcessDetail`、`StudioData`、`Cases` 漂移 | Track A |
| `input-data`: 构造式建模（非法状态不可表示） | `RUN_PHASES`/`RUN_STATUSES`、`ReadTextResult`、`PresentWatermark`、`CompareAgentPackResult`、`verify-no-unknown-casts.ts` | 部分已有 | 存在 7 处布尔/可选大杂烩（`ProjectionData`、`WorkspaceCasesRow`、`ProjectionPublishState`、`CashflowPeriodInput`、`CashflowStrategySummary`、`ResolveRunResult`/`EnterSessionResult`、`CliCommand`）、`ArtifactSink` expando、`Number.MAX_SAFE_INTEGER` 哨兵 | Track A |
| `input-data`: 收窄层级与穷尽 `switch` + `assertNever` | `src/shared/contracts.ts:569`、`read.ts:192`、`publish.ts:148` | 部分已有 | 8 处 `switch` 仅 3 处有 `assertNever`；重复定义两份 `assertNever`；6 张闭集表仍用 `Record<string, ...>`；14 个 `BIZSIM_WEB_*` 未入 `BIZSIM_ERROR_CODES`；`CaseRootPath`/`WorkspaceRootPath`/`IngestFileStatus` 零使用 | Track A |
| `input-data`: 并发先拆写、后加锁与幂等收敛 | `src/lib/write.ts`、`withLock`、`withGuardedCaseLock`、`call_id` 幂等、`withStagedCaseDir` | 部分已有 | 存在 `_run-settings.json` 与 `setup.json` 无锁读改写竞态、`mutateStateWithAudit` `expect` 顺序倒置、`_inbox-*`/`view-sessions` 非原子直写、`present`/`ask` 追加 vs `rerun` 截断竞态、宿主事件循环同步 `Atomics.wait` | Track A |
| `input-data`: 最简全函数刹车 + 不乱套抽象 | `docs/engineering/code-discipline.md`、`openspec/policies/simple-reliable-control.md` | 已有更强 | 已有反预防性拆包（[R-002](../../../../openspec/rejected/platform.md#r-002)）与“无第二消费者不立新抽象” | — |

## 2. 左头：智能体四类核心 Schema 边界

| 05 来源章节与机制 | 本仓既有资产（主要载体） | 判定 | 实证差距或禁区依据 | 归属主线 |
|---|---|---|---|---|
| `input-data` §三-1: 派活 5 项契约 + 子代理结构化回执（含 `Dropped`、边界丢弃重派上限 1 次） | `presets/lead/preset.patch.yml`、`src/hitl/role-guard.ts`、`src/lib/gates/trace.ts` | 真缺口 | 上游 `tool-subagent` 仅收自由 `prompt`；无返回回执 Schema、`Dropped` 与重派规则；`trace.ts` 只验 `lastTurnOutcome === 'end'` + 非空文本；`work/<lens>.md` 与 `work/red-team.md` 零门禁 | Track B |
| `input-data` §三-1b: 派活防锚定 & 方法文件可达 | `src/lib/gates/panel.ts:34-68`（仅查 `panel/brief.md`） | 部分已有 | `prompt` 无防锚定约束；`analyst` 必读任务书方法文件但 `method-library.md` 无按 lens 方法文件（D9） | Wave 0 / Track B |
| `input-data` §三-2: Tool 契约、结构化错误恢复与 `feature map` | `src/host/typed-tools.ts`、`src/lib/gate-hints.ts`、`src/host/retry-breaker.ts` | 部分已有 | `bizsim_check` 有 JSON + `hints[]`，但 `./bin/bsim check` 无 `--json` 无提示、CLI 全错压成 exit 2 散文；`gate-hints.ts:243` 误指 `CANDIDATE.md`（D6）；`probes/e2e/` 缺按用户场景的 Feature Map | Wave 0 / Track B / C |
| `input-data` §三-3: 上下文指针化（`guard-the-context-window`） | `scaffold/AGENTS.md`、`src/host/case-anchor.ts`（`<=250 B`）、`bsim ingest` inbox、DSH `spill-policy` | 部分已有 | `surface-audit.ts` 字节/KV 预算只是 `show` 探针非门禁；`COMMUNICATION.md`（10.2 KB）与 `OPERATIONS.md`（11.3 KB）混装过胖；子代理未配 `instructionFileCandidates` | Track B |
| `input-data` §三-3b: verdict / 缓存绑定不可伪造内容哈希（`git patch-id`） | `tools/dev/closeout-receipt.ts`（`codeDigest`）、`packIdentity`、`basisDigest`、`briefDigest`、`planDigest` | 部分已有 | 运行态很强；但研发侧 `closeout`/`archive-change` 未把评审结论绑定到 `codeDigest`/`git patch-id`，`checks/release/page-evidence.ts` 仍绑易变 `HEAD` SHA，`closeoutLaneEvidenceErrors` 仍查 `tasks.md` 散文 | Track E |
| `input-data` §三-4: 运行态只追加决策/执行轨 | `decisions/DECISIONS.md`、`logs/checks.md`、`RUN_RECORD.md`、`PROTECTED_WRITE_FILES` | 部分已有 | `journal.md` 未入写保护且存在前插/后追加与读写权限双重矛盾（D9）；`assessment/DECISIONS.md`、`DECISION.json` 在 H1 后、`pev/a/iter-*/PLAN.md` 在验证后可被静默改写 | Wave 0 / Track B |
| `delegation` §五: 研发侧只追加 6 列 `decisions.tsv` / 9 列 `decision.tsv` | `openspec/rejected/*.md`、`design.md`、`runtime/reports/closeout/history.jsonl` | 冲突不借 | [R-047](../../../../openspec/rejected/repo.md#r-047) 禁并行决策账本；[R-061](../../../../openspec/rejected/repo.md#r-061) 禁新台账；改为强化既有 `review-packet` 与卡片 `review_note` | Track E |
| `delegation` §五: 跨厂商只读复查 + `Attention` 首行 `reviewed by <model>` | `tools/backlog/card.ts:588-595`（guarded seam 要求 `subagent:<id>`）、`tools/openspec/closeout.ts:327-331` | 部分已有 | `renderReviewPacket` 仅收 blocker、丢掉非阻断风险 `Attention` 与排除项 `Dropped`；guarded seam 以外允许作者自审（`agent`）；不强制跨厂商（对齐 12-23 研究结论） | Track E |

## 3. 中间底座：脚本杠杆、去 `How` 派活、命名原则审计与信任前置

| 05 来源章节与机制 | 本仓既有资产（主要载体） | 判定 | 实证差距或禁区依据 | 归属主线 |
|---|---|---|---|---|
| `delegation` §一: `build-the-lever`（确定性动作进脚本，非琐碎即造工具） | `bsim`（`ingest`/`init`/`basis --write`/`calc`/`brief --sync-facts` 等）、`tools/dev/`、`tools/openspec/`、`tools/backlog/` | 部分已有 | 仍有 5 项运行态高频抄写（`SRC-1`/`## Sources`/`## Coverage`、`SCENARIOS.md` 计算列、64-hex digest、`panel brief/tally`、`_run-settings`+`FINAL` 机械段）与 `research` 归档工序由 LLM 徒手做 | Track B / E |
| `delegation` §二-1: 派活 5 放 3 删（删掉 `How` 与手写步骤清单） | `presets/{analyst,critic,panelist,validator}/preset.patch.yml`（精简结果契约） | 部分已有 | 子代理精简；但 Lead `preset.patch.yml` 与 `start/SKILL.md` 仍堆满过程式步骤、固定开场白与 CLI 拼接，且 `simulate`/`synthesize` 与 `start`/`intake` 互相矛盾（D9） | Wave 0 / Track B |
| `delegation` §二-3: 命名原则转向 + “改变了哪一个决定”反口号审计 | `question-patterns.md:14-15`、`critic/SKILL.md:20-21` | 真缺口 | Lead 顶层与各阶段技能缺一条决策增量命名原则（“只保留能改变决策/kill criterion 的分析”），且无针对硬套模板/空泛汇报的反口号检查 | Track B |
| `delegation` §三-1: 子代理反官僚（kickoff bar 即全部 bar、可逆自决、仅 4 类停） | `presets/*/preset.patch.yml`（无 `ask_user`、无委派权）、`openspec/methods/bug-fix.md` | 部分已有 | 角色权限隔离强，但 `pev/*/EXECUTE.md` 零读取却每轮必写、`DISPOSITION.md` 空 finding 必写、`panelist` 硬性 `(3)/(3)/(3)/(2)` 制造注水 | Track B |
| `delegation` §三-2: 赢得信任 4 条件 + 各阶段有权拉停产线（stop the line） | `validator`（零 CRITICAL 才 PASS）、`critic`（kill criterion）、`bsim block`、`openspec/methods/` Stop conditions | 部分已有 | H0 偏置严重：`start/SKILL.md` 与 `COMMUNICATION.md` 硬编码 `Confirm (Recommended)` 在前，缺“材料不足主动推荐 `Stop`”授权；`closeout`/`prove-red` 未校验 `lib/client.js` 产物新鲜度前置 | Track B / E |
| `delegation` §四: 无纸面规划技能，用一次性 `prototype` / `arena` 探索退路 | `_backlog/research/<thread>/candidates/`（仅文字/资产，无代码原型惯例） | 部分已有 | [CHARTER §16](../../../../CHARTER.md) 与 [R-057](../../../../openspec/rejected/repo.md#r-057) 限制目录树；在既有 `candidates/` 与 `runtime/tmp/` 中明确一次性代码/Prompt 原型与 A/B 退路即可 | Track E |
| `delegation` §四: `sequence-verifiable-units` vs `outcome-oriented-execution` | `openspec/methods/`（单活跃变更、小步保绿） | 已有更强 | 研发节奏明确，且 `R-061` 分层收尾 | — |
| `ideas-and-source-map`: `interrogate` 公开 `Dropped` 清单 / `blast-radius` 诚实标 `unproven` | `openspec/methods/bug-fix.md`、`Deviation Register` | 真缺口 | 评审包当前丢掉 `Dropped`；可并入 Track E 评审模板，零新台账 | Track E |
| `ideas-and-source-map`: `statechart` / TLA+ 状态机检验 | `tests/lib/run/state-sequence-invariants.spec.ts`（`fast-check` PBT） | 已有更强（务实替代） | 已用真实 `TRANSITIONS` 表 + `fast-check` PBT 覆盖，暂无需引入 TLA+ 工具链 | — |

## 4. 右头：传统软件双编辑标尺与真表面验收

| 05 来源章节与机制 | 本仓既有资产（主要载体） | 判定 | 实证差距或禁区依据 | 归属主线 |
|---|---|---|---|---|
| `output-behavior` §一: 双编辑标尺（破行为必红 / 改内部必绿） | `dsh-whole-client-*.vitest.ts`、`dsh-plugin-lifecycle.spec.ts`、`owner-pair-parity.spec.ts`、`bash-differential.e2e.ts`、`hostile-artifact-matrix.spec.ts` | 部分已有 | 仍拖着 18 套（含 19,600 行 `cockpit-*.spec.ts`）假 React hook 套件、`dsh-whole-client` 内 `makePluginCtx` 泄漏、5 套提示词散文正则套件、多处锁死 CSS/编译后 JSX 计数与英文 stderr 散文 | Track D |
| `output-behavior` §一: 宁要真命令、不要坏单测（`tdd` 报修前红输出与修后绿） | `tools/backlog/prove-red.ts`、`tools/backlog/reverse-patch.ts` | 部分已有 | `prove-red.ts:183-191` 对 `dom-replay.ts` 软链主树已修 `lib/` 而不重建，导致 `src/client/**` 反向补丁假绿（D4） | Wave 0 / Track D |
| `output-behavior` §一: 等价迁移显式声明 `bugs included` | — | 仅按需 | 当前无大引擎等价迁移任务，留作后续方法备忘 | — |
| `output-behavior` §二-1: 代理信号零信用 + 冷启动真表面四不准 | `probes/e2e/cdp-harness.ts`（4 合 1 oracle）、`session.ts`、`page-replay.ts`、`dsh-page.ts`、`dom-replay.ts` | 部分已有 | `cockpit-shot.ts` 硬编码 macOS Chrome、用 `sleep(1500..3000)` 且只等任意按钮；`dsh-page.ts`/`session.ts` 端口分配非原子；`session.ts` 空 `workspaceChip` 不阻断；`probes/eval/run.ts` 缺进程组 `-pid` 清理 | Track C |
| `output-behavior` §二-1: 故意破坏验活（Mutation Testing） | `checks/mutants/run.ts`（80/80 killed）、`checks/quality/gate-red-proofs.json`（32/32） | 部分已有 | 4 个 0-mutant 盲区（`presets/`/`cordis.patch.yml`、`probes/eval/`、`src/shared/`、`dsh-whole-client`/`dom-replay`）；`mutants/run.ts:956-961` 同样不重建 `lib/client.js`；`checks/` 变异目标无过期提示 | Track D |
| `output-behavior` §二-2: `benchmark-checklist` 性能七问 | `tools/dev/closeout-receipt.ts`、`probes/analyze/closeout.ts` | 暂不强求 | 本仓核心痛点是正确性与收尾耗时而非微基准吞吐；只对 Eval 补中位数/IQR/noise floor（见下表） | Track C |
| `ideas-and-source-map`: 替身环境差异清单（容器 vs 真目标） | `docs/engineering/evaluation.md`（四不等式：`mounts ≠ behaves ≠ installs ≠ approved`） | 已有更强 | 既有四不等式与 `dom-replay` vs `dsh-page` vs `pack-install` 分层明确 | — |

## 5. 右头：智能体零泄题盲测 Eval、`explain-the-number` 与冻结谓词

| 05 来源章节与机制 | 本仓既有资产（主要载体） | 判定 | 实证差距或禁区依据 | 归属主线 |
|---|---|---|---|---|
| `output-behavior` §三-1: 10 考场禁词与去观察者效应 | `probes/eval/fixtures.ts:144-195`（`checkEvalHygiene`） | 部分已有 | 漏扫物化 `mat.initialSnapshot`（17/29 `sample.md`、21/29 `frame.ts`、8/29 `basis.ts`、4/29 `panel.ts` 泄 `fixture`/`rubric`）；漏 4 个禁词与中文考场词；`runLiveEval()` 未执行；5 切片 `human/ANSWERS.json` 可被读取（D3） | Wave 0 / Track C |
| `output-behavior` §三-1: 有机提问，不透露规则/不问“用了哪些 skill” | `probes/eval/cases/*/case.json`（无自述提问） | 真缺口 | 29 条切片中绝大多数 prompt 直接喂给内部字段/枚举/禁令（甚至 3 条 `negative_control` 明写“不要改文件”），严重掩盖真实技能增量 | Track C |
| `output-behavior` §三-2: 事前预注册 + 同 `(task, model)` 基线对拍 | `probes/eval/stats.ts:156-229`（`validateEvalManifest`） | 部分已有 | `--compare` 丢弃 `manifest` 不验同模型/同 `evalSetSha`（D1）；`run.ts:154` 硬编码 `PACK_DIR`，无 `--pack-dir`/`--variant`/预注册artifact | Wave 0 / Track C |
| `output-behavior` §三-2: 负向控制 + 留一消融 + 1 次 Pilot 基线 | 3 条 `negative_control` + 2 条 `sec-counterexample-*` | 部分已有 | 3 条 `negative_control` 均 `severity: "standard"`，全挂仍 `pass`（D2）；无 `--ablate` 与 `--pilot` 天花板/地板筛查；负向控制不测步数/输出膨胀 | Wave 0 / Track C |
| `output-behavior` §三-2 & §二-2: `k>=2` 重复、方差、`explain-the-number`（完成/跨轮/limiter/成本 `spread`） | `repeat >= 3`、`pass@k`/`pass^k`、Wilson CI、单侧 Fisher `INCONCLUSIVE` | 部分已有 | 缺跨 trial 耗时/token/步数 median/IQR；缺完成率与 `always-pass`/`flaky`/`always-fail` 分桶；缺 `limiter` 失败类汇总；`--compare` 不看成本/延迟漂移 | Track C |
| `output-behavior` §三-2: 先报全量（ITT）再报按协议切片 | `run.ts:822-835`（超时计 FAIL） | 部分已有 | `runLiveEval()` 循环无 `try/catch`，单 trial 崩溃直接中断整批且无报告；未拆 ITT 与 completed-only 双口径 | Track C |
| `output-behavior` §三-2: 仅审本工作区 transcript、核实实验组真读变体与对照组未偷窥 | 全量保留 `<stem>-transcripts/*.jsonl`、`diagnoseRun()` 12 类异味 | 部分已有 | `oracle.ts:evaluateMinefields()` 丢弃了 `outside-case-read`/`source-tree-fishing`/`host-home-fishing`；live trial 未核实 `inspectReplaySurface()` 与目标 `SKILL.md` 读取；DSH 子进程 `cwd: REPO_ROOT` | Wave 0 / Track C |
| `output-behavior` §三-2: 确定性探针先于裁判 + 异厂商双序盲评 + 人类成对盲审 | 全确定性 oracle + `stats.ts` Judge manifest 守卫 | 冲突不借（阻塞门禁）/ 真缺口（非阻塞盲审） | 遵循 [R-054](../../../../openspec/rejected/repo.md#r-054) 绝不设为阻塞门禁；当前语义“Schema 合法但胡说”层为 0——缺人类成对盲审 A/B 导出包与可选跨厂商双序校准 Judge 实现 | Track C |
| `output-behavior` §四: 冻结退出谓词（防放宽阈值宣胜） | `checks/quality/baseline-guard.ts`、`checks/quality/lint-ruleset.baseline.json`、`BSIM_ALLOW_BASELINE_RELAX` | 已有更强 | 已有四本基线防放松棘轮（含 `expires` 推后拦截）与 CI PR base 对比；补齐 `document-only.ts` 吞错棘轮与 `closeout` 哈希绑定后闭环更严 | Track D / E |
