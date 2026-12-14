---
status: 调研中
opened: 2026-12-14
---

# single-agent-harness-borrowing：结合 DSH 原生能力与历史 Bug 考古，借鉴 single-agent-engineering 强化双系统质量

> 问题：围绕 `ai_dsh_bsimulation` 的「生产态研发 Harness」与「运行态 BizSim 插件 Harness」两套系统，如何以 `vendor/dsh` 原生能力为第一优先（先挖满原生，实在不够再补），结合 Git 历史 781 条漏网 Bug 的根因教训，从 `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering` 及其上游章节（`RE-01..RE-51`）精准借鉴高杠杆质量机制并守住显式克制边界？
> 消费者：用户委托（2026-12-14）
> 产出的卡：—
> 结论：—
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) | 主报告：双系统基线、DSH-First 借鉴原则、7 处一手代码盲区、生产态与运行态分波借鉴设计、显式克制边界与候选卡提案（活文档） | 2026-12-14 |
| [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) | 双底座实证：上篇深挖 `vendor/dsh` 原生组件/钩子/测试设施的「已用 / 闲置未用满 / 原生留白」三档地图；下篇考古 Git 历史 781 条漏网 Bug 的 6 条结构性根因（活文档） | 2026-12-14 |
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
- **核心执行、提示与工具管道**：`vendor/dsh/packages/core/agent-loop/README.md`、`vendor/dsh/packages/core/agent-loop/src/runtime-context.ts`、`vendor/dsh/packages/core/tools/README.md`、`vendor/dsh/packages/core/tools/src/contracts.ts`、`vendor/dsh/packages/core/system-prompt/README.md`
- **守卫、沙箱与文件观察**：`vendor/dsh/packages/guard/README.md`、`vendor/dsh/packages/guard/repeat-tool-reminder/README.md`、`vendor/dsh/packages/guard/repeat-tool-reminder/src/index.ts`、`vendor/dsh/packages/sandbox/README.md`、`vendor/dsh/packages/sandbox/sandbox-policy/README.md`、`vendor/dsh/packages/sandbox/sandbox-policy/src/index.ts`、`vendor/dsh/packages/fs/fs-observation-policy/README.md`、`vendor/dsh/packages/interaction/permission-presets/README.md`
- **压缩、上下文、目标、技能、子代理、交付与会话查询**：`vendor/dsh/packages/compaction/README.md`、`vendor/dsh/packages/compaction/compaction/README.md`、`vendor/dsh/packages/context/README.md`、`vendor/dsh/packages/context/agent-instructions/README.md`、`vendor/dsh/packages/goal/goal-round-driver/README.md`、`vendor/dsh/packages/skill/tool-skill/README.md`、`vendor/dsh/packages/subagent/tool-subagent/README.md`、`vendor/dsh/packages/deliverables/README.md`、`vendor/dsh/packages/session-query/README.md`、`vendor/dsh/packages/spill/README.md`
- **无密钥测试栈**：`vendor/dsh/packages/test-support/README.md`、`vendor/dsh/packages/test-support/llm-replay/README.md`、`vendor/dsh/packages/test-support/llm-mock-server/README.md`

### 源头 C · 本仓生产态与运行态源码及契约

- **契约与治理**：[CHARTER.md](../../../CHARTER.md)、[evaluation.md](../../../docs/engineering/evaluation.md)、[testing.md](../../../docs/engineering/testing.md)、[agent-eval-and-harness.md](../../../openspec/policies/agent-eval-and-harness.md)、[triggers.md](../../../openspec/triggers.md)、[rejected/README.md](../../../openspec/rejected/README.md)（及 [agent.md](../../../openspec/rejected/agent.md)、[run.md](../../../openspec/rejected/run.md)、[repo.md](../../../openspec/rejected/repo.md)）
- **生产态门禁、变异、Eval 与现有矩阵**：`checks/gates/index.ts`、`checks/gates/research.ts`、`checks/gates/hygiene.ts`、`checks/gates/docs-links.ts`、`checks/terms.ts`、`checks/quality/baseline-guard.ts`、`checks/mutants/run.ts`、`probes/eval/oracle.ts`、`probes/eval/run.ts`、`probes/analyze/defect-families.json`、`probes/analyze/escape-rate.ts`、`probes/analyze/surface-audit.ts`、`tests/evidence/llm-fault-recovery.e2e.ts`、`tests/evidence/replay-hang-interrupt.e2e.ts`、`tests/evidence/subagent-replay.e2e.ts`、`tests/hitl/write-fence-matrix.spec.ts`、`tests/lib/run/transaction-matrix.spec.ts`
- **运行态插件**：`packages/bizsim-pack/README.md`、`packages/bizsim-pack/cordis.patch.yml`、`packages/bizsim-pack/src/index.ts`、`packages/bizsim-pack/src/hitl/egress.ts`、`packages/bizsim-pack/src/host/typed-tools.ts`、`packages/bizsim-pack/src/host/trace-log.ts`、`packages/bizsim-pack/src/lib/session-log.ts`、`packages/bizsim-pack/src/lib/trajectory-diagnose.ts`、`packages/bizsim-pack/src/lib/check.ts`、5 份预设（`packages/bizsim-pack/presets/{lead,analyst,critic,panelist,validator}/preset.patch.yml`）与 12 份技能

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

## 给独立 Reviewer 的重点核查哨点

1. **同日已落地改动 vs 报告时效漂移**：`5bb7bcc2`（`0.6.4`）已落地 `tests/hitl/write-fence-matrix.spec.ts`、`tests/lib/run/transaction-matrix.spec.ts` 及 `command-commit-integrity`（11 条写路径原子性收口）；请核查 3 份材料中哪些“尚未落地/缺失”的描述已成现态，并把缺口表述收束到**剩余未覆盖部分**（如完整 A–D 矩阵与真实执行器 `ParseGap` 差分）。
2. **子代理实际工具面边界**：`packages/bizsim-pack/presets/validator/preset.patch.yml` 仅挂载 `tool-fs` 与 `tool-skill`（无 `tool-fs-search` 与 `tool-bash`）；请据此校对 [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) §4 P0-1 对 `validator` 读隔离拦截面的表述精确度。
3. **`ctx.tools.guard()` 同步契约 vs `tools/pre-execute` 异步契约**：对照 `vendor/dsh/packages/core/tools/src/contracts.ts`，核查将 `egress.ts` 及 3 个 Minefield 接入单调 `tools.guard()` 时在同步返回值、入参形态或异步读盘上是否存在契约摩擦。
4. **`dsh-base` 其余默认已启用原生的再利用评估**：如 `sandbox-policy`（默认 `workspace-write`）、`fs-sandbox`、`bash-sandbox`、`goal-round-driver`（`maxGoalRounds`）、`spill-policy`、`tool-result-pruner`、`session-projection`——复核现有方案是否还能进一步下沉到 DSH 原生能力，避免多余自研。
5. **与 11-13 / 12-05 两轮早期逃逸复盘衔接 & 三份材料间去重**：核对首版三份材料内部是否存在重复段落，并结合 `2026-11-13-why-bugs-escape` 与 `2026-12-05-post-ux-escape-autopsy` 的教训检查本次建议是否漏掉已知历史规律或重复已否决路线。
