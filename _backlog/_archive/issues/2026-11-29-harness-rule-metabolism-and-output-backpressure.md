---
status: 已结
opened: 2026-11-29
type: Task
review: agent
reviewed: 2026-11-29
reviewer: subagent:d554a585-5ecb-495f-9232-17830285aae5
review_note: AC1: AGENTS.md slimmed to 53 lines (42 non-empty <= 100), checks/gates/process.mjs + tests/contracts/doc-contract.spec.mjs budget tightened 140->100 + repo-gates.test.mjs regression + checks/gates/host-boundary.mjs remediation hints; AC2: tools/dev/run-silent.sh (0755, LF, pipefail, <=40 lines stderr, -- & --help, RUN_SILENT_LOG_DIR) + tools/dev/README.md + tests/checks/dev/run-silent.test.mjs (4/4); AC3: probes/analyze/surface-audit.mjs (>4KB hotspots, KV-Cache prefix risks, DSH spill-policy/tool-result-pruner) + docs/engineering/dev-loop.md (rule metabolism, Stress-test & Strip, KV Cache) + tests/checks/analyze/surface-audit.test.mjs (3/3); AC4: CHARTER.md §14 closed cleanly (133 lines <= 135); AC5: pnpm test:census (217 suites), pnpm verify (22 gates PASS), pnpm openspec:check PASS, pnpm test (217 files, 1916 cases PASS), pnpm test:coverage & client PASS, zero vendor/dsh or packages/bizsim-pack edits.
---

# Issue: 落地 Harness 规则代谢、AGENTS.md 百行瘦身与开发侧输出背压

## 问题与期望结果

上游研究：[2026-11-29-test-strategy-harness-and-agent-eval](../research/2026-11-29-test-strategy-harness-and-agent-eval/README.md) · 宪章落点：[CHARTER.md §14](../../../CHARTER.md) + [openspec/policies/agent-eval-and-harness.md](../../../openspec/policies/agent-eval-and-harness.md)。

对照 RE-02（Coding Harness 非测试控制面）与 `vendor/dsh` 的 `Model Experience / KV Cache effect` 纪律，本仓在控制面抗熵上存在三处实际磨损：
1. **根 `AGENTS.md` 轻度膨胀与 `Lint Leakage`**：当前根 [AGENTS.md](../../../AGENTS.md) 为 138 行（预算 140 行，已超 RE-02 推荐的 `≤100` 行硬上限），其中 `## Rules` 复述了多条已由 `checks/gates/` 硬执法的机械细则，每轮开发会话都在支付无必要的常驻注意力税。
2. **缺少开发侧确定性输出背压包装（`run_silent` + `pipefail`）**：给 Coding Agent 跑 `pnpm verify` / `pnpm test` / `pnpm test:mutants` 时，长输出容易撑爆上下文或诱发 Agent 随手拼接 `| tail` / `| head` 吞掉非零退出码造假绿；尚未提供全绿静音 1 行、失败精准摘错并将完整日志落盘 `runtime/logs/` 的标准背压入口。
3. **缺少规则/Skill 代谢审计与 `Model Experience / KV Cache` 检查工具**：产品侧 `lead` preset 挂载 5.4KB patch + 25.5KB skill body（合计 5 个 preset / 11 个 skill 约 45KB），但当前只有 `snapshots/surface/assembled.json` 统计总字节，缺少对“静态前缀 KV-Cache 破坏风险（如动态字段插在系统提示头部）”、“重复/高膨胀 skill 热点”的只读体检，也尚未把“模型换代 `Stress-test & Strip` 流程”固化进工程手册。

期望结果（Goal）：
- 将根 [AGENTS.md](../../../AGENTS.md) 压缩至 `≤100` 行（非空行与总行均 `≤100`），把重复机械条款留在 `checks/gates/` 并在门禁报错中确保自带明确修法提示，同时将 `checks/gates/process.mjs` 与 `tests/contracts/doc-contract.spec.mjs` 的 `AGENTS.md` 预算收紧至 `100`；
- 在 `tools/dev/` 下落地 `run-silent.sh`（强制 `set -euo pipefail`、绿灯 1 行 `✓` 汇总、失败精准吐错误摘要并落盘 `runtime/logs/`、严防 `SIGPIPE` 误触发），在 `tests/checks/dev/` 下配 `run-silent.test.mjs` 负例单测验证绝不吞退出码；
- 在 `probes/analyze/` 下新增只读模型面预算与缓存卫生分析器 `surface-audit.mjs`（检查 `assembled.json` 与 `presets/`/`skills/`/`scaffold/` 的字节分布、超预算热点、以及系统提示动态前缀 KV-Cache 风险），并在 `docs/engineering/dev-loop.md` 固化“规则退出条件 + 换代 `Stress-test & Strip` + `Model Experience / KV Cache`”规程；
- 完成 `CHARTER.md §14` 最后一处 `Limit:` 收口（全部 3 张卡的检出器就位）。

## 当前情况

- 依赖顺序：**顺位 3 / 3**（开发侧工具与制度完全可独立落地；对 `packages/bizsim-pack/presets/` 的实际文案删减严格留待卡 2 `L3.5` With-key 实跑数据证明无回归后另开产品变更，本卡**不修改** `packages/bizsim-pack/` 任何文件，避免无数据推土机重写）。
- 实测基线：`AGENTS.md` 当前 138 行（`process.mjs` 预算 140、`doc-contract.spec.mjs` 预算 140）；DSH `base` 已原生挂载 `spill-policy` 与 `tool-result-pruner`（运行态背压无需重复造轮子）。

## 未决问题

无（所有预算修改点与门禁耦合点已在 `process.mjs`、`hygiene.mjs`、`doc-contract.spec.mjs` 核实清楚）。

## 下一步

按瘦身 `AGENTS.md` + 核对 gate 报错修法 → 在 `tools/dev/` 落地 `run-silent.sh` + 单测 → 在 `probes/analyze/` 落地 `surface-audit.mjs` + `dev-loop.md` 规程 → 回填 `CHARTER.md §14` 的顺序落地并完成独立审查。

## 方案与取舍

### 1. 根 `AGENTS.md` 瘦身至 `≤100` 行 + 预算收紧 + 报错内嵌修法
- 逐行对照 `tests/contracts/doc-contract.spec.mjs` 与 `checks/gates/hygiene.mjs` 必须保留的锚点（如 `CHARTER.md`、`README.md#status`、`Portable by default`、`source tools/dev/env.sh`、`--port` 非 3080 示例），精简 `AGENTS.md` 中与 `checks/gates/` 重复的散文说明，保留“非标命令 + 硬禁忌指针 + 入口路由表”，压至 **`≤100` 总行**；
- 同步将 `checks/gates/process.mjs` 与 `tests/contracts/doc-contract.spec.mjs` 的 `AGENTS.md` 预算从 `140` 收紧至 `100`（防止日后反弹膨胀）；
- 抽查关键 `checks/gates/`（`vendor`、`host-boundary`、`hygiene`、`surface`、`terms`、`doc-maps`）报错文本，确保每条错误消息自带一句可执行修法（RE-02 §03 原则），不依赖 Agent 回头翻长手册。

### 2. 开发侧输出背压包装 `run-silent.sh`（位于 `tools/dev/`，`operate` 面）
- 在 `tools/dev/` 下新建 `run-silent.sh`（LF 行尾，chmod +x，登记到 `tools/dev/README.md` 过 `doc-maps`）：
  - 顶部强制 `set -euo pipefail`；
  - 用法：`bash <repo>/tools/dev/run-silent.sh <label> -- <cmd...>`（或经 `package.json` 入口调用）；
  - 成功时输出单行 `✓ <label> (<duration>s)`（可选附带从输出提取的测试计数摘要）；
  - 失败时将完整 stdout+stderr 写入 `runtime/logs/<label>.log`，向 stderr 精准输出最多 40 行失败上下文（使用 `grep -m` 避免 `pipefail` 下 `SIGPIPE 141` 误伤），并**原样透传原始非零退出码**；
- 在 `tests/checks/dev/` 下补齐 `run-silent.test.mjs` 正反例测试：绿灯单行静音、非零退出码原样透传、管道前半段失败不吞码、日志真实落盘 `runtime/logs/`、绝不写入 `~/.dsh`。

### 3. 只读模型面预算与 KV-Cache 卫生审计（位于 `probes/analyze/`）+ 代谢规程
- 在 `probes/analyze/` 下新建 `surface-audit.mjs`（`show` 面，登记到 `probes/analyze/README.md` 与 `package.json` `probe:surface-audit`）：
  - 只读扫描 `snapshots/surface/assembled.json` 与 `packages/bizsim-pack/{presets,scaffold}/`，输出按 preset/skill 排序的字节占比表、单 skill 超阈值热点标记（如 `> 4KB` 供 `Stress-test & Strip` 优先候选）、以及静态系统提示/注入链中潜在的动态内容破坏前缀 KV-Cache 提示；
  - 显性标明 DSH `base` 已原生继承 `spill-policy` 与 `tool-result-pruner`，提醒不要在 BizSim 层手写重复截断器；
  - 在 `tests/checks/analyze/` 下配 `surface-audit.test.mjs` 单测。
- 更新 `docs/engineering/dev-loop.md`：增补简明《Harness 规则代谢与 `Stress-test & Strip` 规程》（含 `warrant` / `refute` 退出原则、模型换代逐件拆除+跑 `L3.5` 黄金集真删除禁留 `_archived/`、以及修改 `presets/`/`skills/`/`scaffold/` 必核 `Model Experience`、`KV Cache effect` 与防过度拒答反例）；
- 更新 `CHARTER.md §14`（总行数严守 `≤135`）：补充 `run-silent.sh` 与 `process.mjs (≤100)` 到 `Detector:`，清理已落地的 `Limit:` 条目。

### 4. 防偏航护栏（`/goal` 执行纪律）
- **严禁修改 `vendor/dsh/`**；**严禁修改 `packages/bizsim-pack/`**（保持 tarball 与 `assembled.json` 摘要零变化，产品侧 Skill 真删留待 `L3.5` With-key 数据支撑后的独立变更）；
- **严禁违反 `doc-contract.spec.mjs`**：瘦身 `AGENTS.md` 时逐项核对所有必需锚点与 `CLAUDE.md` 软链一致性；`CHARTER.md` 严守 `≤135` 行；`docs/` 不写死存量数字、不链 `_backlog/`；
- `.sh` 文件必须为 LF 行尾（`hygiene` 门禁）；
- 本卡触碰 `checks/gates/process.mjs` 与 `CHARTER.md`，按 `_backlog/AGENTS.md` 结卡时**必须**由 `review: user` 或独立 `reviewer: subagent:<id>` 审查。

## 验收标准

- **AC1（`AGENTS.md` 百行瘦身与预算收紧）**：根 `AGENTS.md` 总行数 `≤100` 且保留全部 `doc-contract` / `hygiene` / `process` 必需锚点；`checks/gates/process.mjs` 与 `tests/contracts/doc-contract.spec.mjs` 预算收紧至 `100` 且全绿。
- **AC2（输出背压包装 `run-silent.sh`）**：在 `tools/dev/` 下落地 `run-silent.sh` 并通过 `tests/checks/dev/` 下的 `run-silent.test.mjs` 全部正反例（绿灯 1 行、非零码原样透传、`pipefail` 不吞码、完整日志落盘、无 `SIGPIPE` 误报）。
- **AC3（只读模型面预算与代谢规程）**：在 `probes/analyze/` 下落地 `surface-audit.mjs` 输出文本与 `--json` 热点与 KV-Cache 卫生报表，在 `tests/checks/analyze/` 下配 `surface-audit.test.mjs` 全绿；`docs/engineering/dev-loop.md` 固化 `Stress-test & Strip` 与 `Model Experience / KV Cache` 检查清单。
- **AC4（宪章 `CHARTER.md §14` 收口）**：`CHARTER.md §14` 反映全部新落地检出器且总行数 `≤135`。
- **AC5（全量门禁与独立审查收口）**：`pnpm verify`（21/21）、`pnpm test`、`pnpm test:coverage`、`pnpm openspec:check` 全绿；经 `user` 或独立 `subagent:<id>` 审查后归档为 `已结` 并逐项核销 `AC1..AC5`。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: slims AGENTS.md and tightens its budget gate, adds a silent output-backpressure wrapper under tools/dev/, adds a read-only surface-audit analyzer under probes/analyze/, and documents rule metabolism with zero changes to shipped product pack
- not_split_because: root context budget, dev output backpressure, and model-surface metabolism form one cohesive RE-02 harness hygiene pass without altering packages/bizsim-pack/
- landing_order: 3 of 3

## 落地关联

- change: none (direct: slims AGENTS.md and tightens its budget gate, adds a silent output-backpressure wrapper under tools/dev/, adds a read-only surface-audit analyzer under probes/analyze/, and documents rule metabolism with zero changes to shipped product pack)
