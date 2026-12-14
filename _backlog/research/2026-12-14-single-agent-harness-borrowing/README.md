---
status: 已定性
opened: 2026-12-14
review: user
reviewed: 2026-12-14
reviewer: human:user
review_note: 2026-12-14 二轮对抗源码复审定稿，收敛为 4 张待落地 Issue（Phase 1-4），撤回原 I4 拆门禁与 I6 迁移方案
---

# single-agent-harness-borrowing：结合 DSH 原生能力与历史 Bug 考古，借鉴 single-agent-engineering 强化双系统质量

> 问题：围绕 `ai_dsh_bsimulation` 的「生产态研发 Harness」与「运行态 BizSim 插件 Harness」两套系统，如何以 `vendor/dsh` 原生能力为第一优先（先挖满原生，实在不够再补），结合 Git 历史四波漏网 Bug 考古与实盘实验，回答「为什么门禁与测试全绿仍持续漏 Bug」，并给出可落地的「补充 / 剔除 / 更新」行动清单？
> 消费者：用户委托（2026-12-14）
> 产出的卡：[host-monotonic-role-guards-and-bash-parsegap](../../_archive/issues/2026-12-14-host-monotonic-role-guards-and-bash-parsegap.md)、[eval-oracle-ecg-and-typed-tools-skill-sync](../../_archive/issues/2026-12-14-eval-oracle-ecg-and-typed-tools-skill-sync.md)、[dsh-native-reanchor-breaker-and-session-query](../../_archive/issues/2026-12-14-dsh-native-reanchor-breaker-and-session-query.md)、[mutant-blindspots-baseline-guard-and-gate-cap](../../_archive/issues/2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap.md)
> 结论：经 Exp 1–8 实盘取证与二轮对抗源码复审（拦截 13 处误判/潜在破坏点）：取消原 `I4` 拆门禁（实测并发墙钟仅 3.42s）与原 `I6`（`ANSWERS.json` 迁移违背 `R-009`/`R-021`/`T-032`），最终定稿并立出 **4 张 `待落地` Issue（Phase 1–4）**：① 单调 5 角色 `ctx.tools.guard()` + Bash `ParseGap` 闭环；② `oracle.ts` 3 真 Bug 修复 + `typed-tools`/12 技能对齐；③ `ctx.systemPrompt.context` 重锚（`T-012`）+ 非篡改断路器 + Cockpit 实时 `ctx.sessionQuery`；④ 高危 `0-mutant` 补盲 + `baseline-guard` 加固 + `GATE_LIST <= 32` 冻结与覆盖率热点压降。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md) | **核心实验与落地清单（v2+Exp 6–8）**：8 组零篡改实盘取证、四波漏 Bug 根因模型、**「补充 / 剔除 / 更新」硬决策三表**、以及精确到文件面与避坑方案的 **6 张 85%–95% 可行蓝图（`I1–I6`）** | 2026-12-14 |
| [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) | 主报告：双系统基线、DSH-First 借鉴原则、已对照 Exp 1–8 校准的 7 处源码盲区、生产态与运行态借款设计、显式克制边界与收敛蓝图导航（活文档） | 2026-12-14 |
| [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) | 双底座实证：上篇深挖 `vendor/dsh` 11 组原生能力（含 5 角色 `tools.guard`、`systemPrompt.context`、`repeat-tool-reminder`、`fs-sandbox`、`office-kit` 实测）；下篇串联 `11-13`→`12-05`→`12-13`→`12-14` 四波缺陷与 32 门禁实况（活文档） | 2026-12-14 |
| [upstream-mechanism-audit.md](upstream-mechanism-audit.md) | 逐章全量机制审计台账：覆盖 `BRIEF` / `probes-and-gates-map` / `MODEL` 及上游 `RE-01/02/03/11/12/21/22/31/41/51`，按「上游证据边界 × DSH 原生度 × 本仓现状 × 处置结论」1:1 建账（活文档） | 2026-12-14 |

---

## 委托上下文与硬约束

1. **双系统视角**：同步审视本仓 **生产态研发 Harness**（门禁、测试车道、Eval、Anti-Gaming、规则代谢）与 **运行态 BizSim 插件 Harness**（`packages/bizsim-pack/` 交付进 DSH 后的钩子、类型化工具、围栏、子代理、驾驶舱与长对话稳态）两套系统的质量保障。
2. **核心借鉴源**：彻底挖掘同父目录下外部知识库 `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering/` 及其直链上游章节（`MODEL.md` 与 `RE-01/02/03/11/12/21/22/31/41/51`）。
3. **DSH-First 原则（先挖原生、不重造轮子）**：优先深度挖掘并利用 `vendor/dsh` 原生已有的组件、工具、生命周期钩子与无密钥测试设施，只有确认原生有意留白或无法直达业务不变量时，才在 `packages/bizsim-pack/` 或仓内检验层轻量补充；**严禁修改 `vendor/dsh/` 任何字节**。
4. **Git 历史 Bug 考古**：结合本仓 Git 历史上大量漏网 Bug 的波次、家族与逃逸统计反推防线缺口，避免“拍脑袋借工具”。
5. **硬写入边界**：本轮调研只在 `_backlog/research/` 下产出研究材料，不触碰源码、门禁、`docs/`、`openspec/`、`_backlog/issues/`、`_backlog/bugs/` 或外部知识仓。
6. **成稿背景与审查交接**：本轮需求经用户多轮增量输入后先于 `3dea082f` 落盘首版 3 份材料；以下列出全部信息源头、版本 SHA、可复跑取证命令与重点核查哨点，供独立 Reviewer Agent 对照原始材料做结构性审校与精炼。

---

## 信息来源与版本基线

| 实体 | 定位 | 精确基线（Commit SHA / Tag） |
|---|---|---|
| `ai_dsh_bsimulation` | 本研究目标仓 | 研究起点基线 `5bb7bcc2`（紧随 `Release 0.6.4` `e41bfc0a`）；首版 3 份材料提交 `3dea082f` |
| `vendor/dsh` | 本仓只读宿主子模块权威 | `9c2670d3bce5275e0d1610272958121af87787bb`（tag `dsh-v0.2.2-rc.5`） |
| `ai_dev_harness_testing` | 外部 Harness 测试知识库（兄弟仓） | `72271ad15c2af9d3a8755e134ee3bd8e23649d34` |

### 源头 A · 外部知识库 `ai_dev_harness_testing`（仅作外部参照，不建站外 Markdown 链接）

- **场景入口与总纲**：
  - `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering/README.md`
  - `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering/BRIEF.md`
  - `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering/probes-and-gates-map.md`
  - `ai_dev_harness_testing/40-for-coding-agents/AGENTS.md`
  - `ai_dev_harness_testing/MODEL.md`
- **已查核直链上游交付章节（均在 `ai_dev_harness_testing/` 下）**：
  - `20-deliverables-traditional/re-01-test-strategy/07-agent-native-verification.md`
  - `20-deliverables-traditional/re-02-harness-engineering/03-linter-deep-dive/{02-capability-ladder,03-ai-era-playbook,04-operating-model}.md`、`05-lifecycle-gates-and-workflows.md`、`06-retrospect-compound-and-gc.md`、`07-adaptive-growth-and-hygiene.md`
  - `20-deliverables-traditional/re-03-e2e-and-exploratory/05-human-vs-agent-exploratory.md`
  - `20-deliverables-single-agent/re-11-agent-eval-engineering/{01-why-agent-evals-lie,02-trajectory-tool-and-mcp-oracles,03-llm-judge-calibration-and-meta-eval,04-eval-harness-internals-and-sandboxes,05-eval-economics-and-subset-routing,06-model-drift-regression-and-rollout}.md`
  - `20-deliverables-single-agent/re-12-agent-runtime-contracts-and-simulation-testing/{01-mcp-contracts-and-conformance,02-compaction-cliff-and-governance-decay,03-synthetic-user-simulator-validity,04-adversarial-and-multilingual-simulation,05-process-compliance-and-runtime-monitors,06-skill-regressions-and-state-testing,07-agent-artifact-linters}.md`
  - `20-deliverables-multi-agent/re-21-multi-agent-orchestration-and-resilience-testing/01-single-vs-multi-agent/03-system-boundaries-and-five-architectures.md`、`{03-agent-chaos-and-fault-injection,04-orchestration-harness-internals,05-test-economics-replay-and-idempotency,06-attribution-observability-and-circuit-breakers}.md`
  - `20-deliverables-multi-agent/re-22-cross-boundary-interop-hitl-and-load-testing/01-a2a-protocol-conformance-and-interop.md`
  - `20-deliverables-classics-dynamic/re-31-dynamic-verification-weapons/{01-mutation-testing-in-practice,02-differential-and-metamorphic-oracles,06-triage-factory-and-stack-economics,07-agent-layer-transfer-and-anti-gaming}.md`
  - `20-deliverables-classics-formal/re-41-formal-sim-and-analysis/{01-model-checking-and-trace-validation,05-symbolic-slicing-invariants-and-delta-debugging,06-spec-gaming-and-three-surface-audit,08-agent-era-formal-loop}.md`
  - `20-deliverables-classics-craft/re-51-tests-as-data-and-constrained-dsls/{02-data-ladder-and-constrained-dsls,03-projection-approval-and-side-channels,05-three-zone-protection-and-runner-meta-eval}.md`
- **证据口径提醒**：上游多条 2026 新近论断在上游自身标注 `F / 待人裁决` 并附实验分母、限制条件与厂商/同源 COI 披露；Review 时须核查本研究是否保留了对应限定，无脱离样本的过度外推。

### 源头 B · `vendor/dsh` 原生宿主权威（只读子模块）

- **总览与基础组合**：`vendor/dsh/AGENTS.md`、`vendor/dsh/packages/README.md`、`vendor/dsh/packages/bundle/base/cordis.patch.yml`
- **核心执行、提示与工具管道**：`vendor/dsh/packages/core/agent-loop/README.md`、`vendor/dsh/packages/core/agent-loop/src/runtime-context.ts`、`vendor/dsh/packages/core/tools/README.md`、`vendor/dsh/packages/core/tools/src/contracts.ts`、`vendor/dsh/packages/core/tools/src/pipeline.ts`、`vendor/dsh/packages/core/system-prompt/README.md`、`vendor/dsh/packages/core/system-prompt/src/index.ts`
- **守卫、沙箱、文档工具与文件观察**：`vendor/dsh/packages/guard/README.md`、`vendor/dsh/packages/guard/repeat-tool-reminder/README.md`、`vendor/dsh/packages/guard/repeat-tool-reminder/src/index.ts`、`vendor/dsh/packages/sandbox/README.md`、`vendor/dsh/packages/sandbox/sandbox-policy/README.md`、`vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts`、`vendor/dsh/packages/fs/fs-sandbox/src/index.ts`、`vendor/dsh/packages/fs/tool-fs/src/index.ts`、`vendor/dsh/packages/fs/fs-observation-policy/README.md`、`vendor/dsh/packages/document/tool-office/README.md`、`vendor/dsh/packages/document/office-kit/README.md`、`vendor/dsh/packages/interaction/permission-presets/README.md`
- **压缩、上下文、目标、技能、子代理、交付与会话查询**：`vendor/dsh/packages/compaction/README.md`、`vendor/dsh/packages/compaction/compaction/README.md`、`vendor/dsh/packages/core/agent-loop/src/agent.ts`、`vendor/dsh/packages/context/README.md`、`vendor/dsh/packages/context/agent-instructions/README.md`、`vendor/dsh/packages/goal/goal-round-driver/README.md`、`vendor/dsh/packages/skill/tool-skill/README.md`、`vendor/dsh/packages/subagent/tool-subagent/README.md`、`vendor/dsh/packages/deliverables/README.md`、`vendor/dsh/packages/session-query/README.md`、`vendor/dsh/packages/spill/README.md`
- **无密钥测试栈**：`vendor/dsh/packages/test-support/README.md`、`vendor/dsh/packages/test-support/llm-replay/README.md`、`vendor/dsh/packages/test-support/llm-mock-server/README.md`

### 源头 C · 本仓生产态与运行态源码及契约

- **契约与治理**：[CHARTER.md](../../../CHARTER.md)、[evaluation.md](../../../docs/engineering/evaluation.md)、[testing.md](../../../docs/engineering/testing.md)、[agent-eval-and-harness.md](../../../openspec/policies/agent-eval-and-harness.md)、[triggers.md](../../../openspec/triggers.md)、[rejected/README.md](../../../openspec/rejected/README.md)（及 [agent.md](../../../openspec/rejected/agent.md)、[run.md](../../../openspec/rejected/run.md)、[repo.md](../../../openspec/rejected/repo.md)）
- **生产态门禁、变异、Eval 与现有矩阵**：`checks/gates/index.ts`、`checks/gates/research.ts`、`checks/gates/hygiene.ts`、`checks/gates/docs-links.ts`、`checks/gates/verify-node-next-types.ts`、`checks/gates/verify-export-jsdoc.ts`、`checks/terms.ts`、`checks/quality/baseline-guard.ts`、`checks/quality/coverage-baseline.json`、`checks/mutants/run.ts`、`probes/eval/oracle.ts`、`probes/eval/run.ts`、`probes/analyze/defect-families.json`、`probes/analyze/escape-rate.ts`、`probes/analyze/surface-audit.ts`、`tests/evidence/llm-fault-recovery.e2e.ts`、`tests/evidence/replay-hang-interrupt.e2e.ts`、`tests/evidence/subagent-replay.e2e.ts`、`tests/hitl/write-fence-matrix.spec.ts`、`tests/lib/run/transaction-matrix.spec.ts`
- **运行态插件**：`packages/bizsim-pack/README.md`、`packages/bizsim-pack/cordis.patch.yml`、`packages/bizsim-pack/src/index.ts`、`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/src/hitl/answers.ts`、`packages/bizsim-pack/src/host/typed-tools.ts`、`packages/bizsim-pack/src/host/trace-log.ts`、`packages/bizsim-pack/src/lib/shell.ts`、`packages/bizsim-pack/src/lib/session-log.ts`、`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`、`packages/bizsim-pack/src/lib/check.ts`、`packages/bizsim-pack/scripts/bsim/commands/calc.ts`、5 份预设（`packages/bizsim-pack/presets/{lead,analyst,critic,panelist,validator}/preset.patch.yml`）与 12 份技能

### 源头 D · 本仓历史 Bug 考古与兄弟归档研究

- **同日归档（直接协同对象）**：[2026-12-14-escape-after-750-780](../../_archive/research/2026-12-14-escape-after-750-780/README.md)（31 张探索性 e2e 缺陷与 `BUG-781..787` 实测）
- **此前两轮历史逃逸复盘（首版尚待交叉吸收）**：[2026-11-13-why-bugs-escape](../../_archive/research/2026-11-13-why-bugs-escape/README.md)、[2026-12-05-post-ux-escape-autopsy](../../_archive/research/2026-12-05-post-ux-escape-autopsy/README.md)

---

## 可复跑取证命令

以下只读命令可直接复现首版材料引用的仓内统计与源码现状：

```sh
node probes/analyze/escape-rate.ts --days 365 --families
git log --oneline --grep='BUG-' | wc -l && git rev-list --count HEAD
grep -n "file:" checks/mutants/run.ts | sed "s/.*file: *'//;s/'.*//" | sort | uniq -c | sort -rn
git grep -h "vendor/dsh/" packages/ tests/ probes/ checks/ tools/ | grep -E "import|require|from " | sort | uniq -c | sort -rn
```

---

## 审校哨点核销状态 & 立卡就绪综述（85%–95% 可行度）

### 一、首版 5 条审校哨点均已在 v2 + Exp 6–8 实盘核销（见 [empirical-experiments-and-action-matrix.md](empirical-experiments-and-action-matrix.md)）

1. **已核销 · 同日已落地矩阵 vs 剩余真漏洞**：`0.6.4` 已落 `write-fence-matrix.spec.ts` 与 `transaction-matrix.spec.ts`；但 Exp 1 & 6A 对照真实 `/bin/bash -c` 仍抓出 **10 FN / 2 FP**，5 点修补原型已在 30 条真实 bash 矩阵上实证压至 **`0 FN / 0 FP`**。
2. **已核销 · 全 5 角色实际工具面**：4 个子代理均不挂 `tool-bash`（`panelist`/`validator` 仅挂 `tool-fs`+`tool-skill`）；Exp 8 在 `0.6.4` 上实测 **11/11 跨角色攻击畅通**，45 行统一 `ctx.tools.guard()` 实现 **11/11 全拦 + 6/6 正例全通**。
3. **已核销 · `ctx.tools.guard()` 同步单调契约 & 单测桩影响**：Exp 2（PoC 2A & 2E）实证 `{ prepend: true }` 可绕过 `tools/pre-execute` 而 `ctx.tools.guard()` 不可覆写；Exp 7 摸清需从 `ctx.inject(['tools'], ...)` 单点注册并同步更新 5 套调用 `apply()` 的假 `ctx` 宿主测试。
4. **已核销 · `dsh-base` 原生底座边界与纠偏**：Exp 6B 实证 `systemPrompt.assemble({ scope })` 按 `lead` 动态重锚且不污染子代理；Exp 6C 抓出 `dsh-tool-bash` 失败返 `isError: false` 陷阱并证 `detectShellExitFailure` 断路器可行；Exp 7 确认 `goal-round-driver` 已自带，并纠正了 `office-kit` 不能替代 CLI `bsim ingest` 与 41 处包内 `bizsim-lint-allow` 的实情。
5. **已核销 · 门禁减负与 6 卡收敛落地路线**：Exp 7 热态分解定位出 `node-next-types`（3.84s, 0/307 失败）+ `export-jsdoc`（1.05–1.35s, 0/307 失败）与 9 处依赖文件，原 8 卡收敛为 **85%–95% 可行之 6 张蓝图（`I1–I6`）**。

### 二、可直接拍板进入开卡的推荐执行方案

- **推荐立卡与推进顺序**：**`I1`（P0 · 95%）→ `I2`（P0 · 95%）→ `I4`（P1 减负 · 90%，先删慢税加速后续验证）→ `I3`（P1 原生韧性 · 90%）→ `I5`（P1 变异与防掏空 · 85%）→ `I6`（P2 架构取舍 · 85%）**；
- **`I6` 两项架构取舍建议结论（供审校拍板）**：
  1. **批准将 `human/ANSWERS.json`（仅 3 源码 / 0 CLI 依赖 / 仅 headless H0）迁至宿主安全路径**：用 95% 确定性低成本改动彻底结案“在开放 bash 目录里防伪造”的 P0 困局；
  2. **暂不对接 `office-kit` 做文本摄取、改为评估构建期打包纯 JS 解析器**：保留发货 tarball 零运行时外部依赖，稳步退役 2,345 行手写解析重债。
