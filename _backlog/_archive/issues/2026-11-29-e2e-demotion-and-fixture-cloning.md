---
status: 已结
opened: 2026-11-29
type: Task
review: skipped
reviewed: 2026-11-29
reviewer: agent
review_note: change_count=0 direct test fixture cloning and CLI matrix demotion; AC1..AC5 verified with 54/54 mutants KILLED and dual-scope coverage PASS
---

# Issue: 降级 CLI 矩阵与重复 spawn E2E，并缓存文法语料基线

## 问题与期望结果

上游实证研究：[test-asset-rationality-and-dsh-native](../../research/2026-11-29-test-asset-rationality-and-dsh-native/README.md)（[第一轮盘点](../../research/2026-11-29-test-asset-rationality-and-dsh-native/2026-11-29-dsh-toolkit-and-asset-probes.md) + [Spike 4 分拣表](../../research/2026-11-29-test-asset-rationality-and-dsh-native/2026-11-29-dsh-spikes-and-owner-plan.md)）。

尽管本轮已将 `did-settlement.e2e.mjs` 与 `cockpit.e2e.mjs` 瘦身提速 ~29×，全量测试中 `e2e` lane 仍占总 CPU 时间的 **75.2%**（408.88s / 543.96s），其中最明显的三块纯夹具/子进程浪费源已精确锁定：
1. **CLI 参数/个数矩阵过度 spawn（39.86s CPU）**：`tests/cli/commands-errors.e2e.mjs`（31.11s，单条 `flag schema` 占 20.60s）与 `tests/cli/command-arity.e2e.mjs`（8.75s）对 31 个命令 × 110+ 个 flag/arity 组合逐一拉起 Node 子进程；但 `packages/bizsim-pack/scripts/bsim/cli.mjs` 早已导出 `export async function main(raw)`，只有末尾 7 行 `isDirectEntry()` 退出码包装才真正需要子进程。
2. **5 个库级 E2E 套件每用例重复 6 次子进程建夹具（56.23s CPU）**：`tests/lib/gates/candidate-plan.e2e.mjs`（13.05s）、`tests/lib/gates/iteration-binding.e2e.mjs`（12.68s）、`tests/lib/run/failure-rerun.e2e.mjs`（10.94s）、`tests/lib/method/research.e2e.mjs`（10.84s）、`tests/lib/run/human-control.e2e.mjs`（8.72s）每条用例都在重复跑 `initViaCli` + `advanceViaCli` 多子进程准备初始目录。
3. **`spec` lane 语料库反复拷贝整棵 `scaffold/`（10.26s CPU）**：`tests/lib/gates/grammar-corpus.spec.mjs` 的 `baseline(gate)` 对每份合法/非法语料都重新 `freshRun()`，占掉整个 95 文件 `spec` lane 超过 10% 的算力。

期望结果：
- 在**不减少任何一条断言、不削弱任何变异体（尤其是 `M15`、`M23` 等）抓错力**的前提下，通过进程内 `main(raw)` 降级 + `advance.mjs` 模板克隆 + `baseline(gate)` 缓存，将全量 `pnpm test` CPU 耗时再砍 ~90s+、wall 耗时从 67.5s 压至 ~40–45s、`pnpm test:spec` 压至 ~10–12s。

## 当前情况

- 依赖顺序：**顺位 4 / 4**（纯测试速度与结构优化，建议在顺位 1–3 修红与补齐防线后推进，避免重构期干扰基线判断）。
- `tests/helpers/bundle/advance.mjs` 已具备 `initViaCli` 与 `reviewedViaCli` 的进程内真 CLI 模板克隆基础设施与 `process.once('exit')` 清理逻辑，可直接扩展复用。
- **明确不动的高价值真入口**（已由 Spike 4 判定不可压缩）：`tests/checks/gates/static-shapes.test.mjs`（13.7s 真 `tsc`）、`tests/evidence/recorded-turn-replay.e2e.mjs`（19.9s 真 Web host + `dsh-llm-replay`）、`tests/entry/pack-install.entry.mjs`（3.6s 真 tarball 安装）。

## 未决问题

无（所有目标文件的耗时与变异体依赖已核对清楚）。

## 下一步

按 `## 方案与取舍` 顺序分步重构，每步验证相关变异体仍 100% KILLED，最后跑全量门禁与耗时前后对照并收口。

## 方案与取舍

### 1. CLI 参数/个数矩阵降级（保住 `M15` 与真实退出码入口）
- 检查 `checks/mutants/run.mjs` 中指向 `commands-errors.e2e.mjs` 的变异体（如 `M15 valueless flag coerced to boolean`）：
  - 在 `tests/cli/` 下将 110+ 格的纯 `parseCommand` / `assertPositionalLimit` / `main(raw)` 矩阵迁入 `.spec.mjs`（直接调用 `cli.mjs` 导出的 `main(raw)` 与 `args.mjs`，并安全捕获/还原 `process.stdout`/`stderr` 与 `env`）；
  - 在 `commands-errors.e2e.mjs` 与 `command-arity.e2e.mjs` 中保留精简的真实子进程冒烟（验证 `isDirectEntry()` 报错前缀 `bsim: ...`、exit code 2、valueless `--out` 不创建 `true` 文件、destructive 不回退环境 `DSH_HOME`，以及继续稳杀 `M15`！）。
  - 注意：`M15` 的 `suite` 字段指向 `tests/cli/commands-errors.e2e.mjs`，必须实跑 `pnpm test:mutants --only M15` 确认仍被 KILLED（若 `M15` 改由新 `.spec.mjs` 击杀则同步更新 `checks/mutants/run.mjs` 并重录 baseline）。

### 2. 扩展 `tests/helpers/bundle/advance.mjs` 模板克隆覆盖 5 个重复 spawn E2E
- 在 `tests/helpers/bundle/advance.mjs` 补齐 `decisionReviewedViaCli`（`decision_review` 推进至 `reviewed` + panel + PEV lane）等按 `(type, phases, envKey)` 缓存的真 CLI 模板克隆函数；
- 改造以下 5 个高耗时套件改用模板克隆，同时严守「克隆后每个用例独享隔离 `tmp` 目录、零跨用例状态污染、bundle 内零写死临时绝对路径」：
  - `tests/lib/gates/candidate-plan.e2e.mjs`
  - `tests/lib/gates/iteration-binding.e2e.mjs`
  - `tests/lib/run/failure-rerun.e2e.mjs`（验证 `M23` 仍被 KILLED！）
  - `tests/lib/method/research.e2e.mjs`
  - `tests/lib/run/human-control.e2e.mjs`

### 3. 缓存 `tests/lib/gates/grammar-corpus.spec.mjs` 的 `baseline(gate)`
- 为 `grammar-corpus.spec.mjs` 中的 5 种 gate（`frame`/`basis`/`assessment`/`panel`/`final`）各自只执行 1 次 `baseline(gate)` 并缓存模板目录，循环内每个语料文件只做 `fs.cpSync` 到隔离临时目录再覆写 1 个目标文件，进程退出时统一清理；
- 实跑 `pnpm test:mutants --only M2,M5,M6,M7,M11,M12,M13,M14` 验证全部文法变异体 100% KILLED。

### 4. 防偏航护栏（`/goal` 执行纪律）
- **严禁删除或放宽任何现有断言**，不得通过跳过用例来换速度；
- 如新增或重命名 `.spec.mjs` / `.e2e.mjs` 文件，必须同步更新对应目录 `README.md` 与 `pnpm test:census`；
- 每完成一组改造，必须实跑受影响的定向变异体（`M2,M5,M6,M7,M11,M12,M13,M14,M15,M23`），确保 100% KILLED；
- 最终汇报改造前后的真实实测耗时（`junit.xml` 总 CPU 时间 + `pnpm test` wall 时间 + `pnpm test:spec` wall 时间）。

## 验收标准

- **AC1（CLI 矩阵降级）**：`commands-errors` + `command-arity` 总 CPU 耗时从 39.86s 降至 < 8s，所有 31 命令 × 110+ flag/arity 断言全部保留且真实子进程 `exitCode=2` 冒烟保留，`M15` 实测 KILLED。
- **AC2（5 个重复 spawn E2E 瘦身）**：`candidate-plan`、`iteration-binding`、`failure-rerun`、`research`、`human-control` 全部接入真 CLI 模板克隆，5 文件总 CPU 耗时从 56.23s 降至 < 20s，且 `M23` 实测 KILLED。
- **AC3（文法语料基线缓存）**：`tests/lib/gates/grammar-corpus.spec.mjs` CPU 耗时从 10.26s 降至 < 3s，关联全部文法变异体（`M2,M5,M6,M7,M11,M12,M13,M14`）实测 KILLED。
- **AC4（整体实测提速与零回归）**：`pnpm test` 总 wall 耗时较改造前（67.5s）明显下降（目标 ≤ 48s），0 fail / 0 skip；`pnpm verify`（21/21）、`pnpm test:coverage`、`pnpm test:mutants`（全量 KILLED）、`pnpm openspec:check` 全部通过。
- **AC5（收口规范）**：工作树干净，本卡通过 `pnpm backlog:move` 归档为 `已结` 且逐项核销 `AC1..AC5` 与实测耗时对比。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: test fixture cloning and in-process CLI-matrix demotion with zero product contract change
- not_split_because: all three refactors target the same test-runtime-waste root cause without altering any product capability
- landing_order: 4 of 4 (final speed optimization pass after Cards 1–3)

## 落地关联

- AC1: `tests/helpers/run.mjs` 新增 `runCliInProcess` + `cachedCliTemplate`；`tests/cli/commands-errors.e2e.mjs` 与 `tests/cli/command-arity.e2e.mjs` 将 110+ flag/arity 组合矩阵降级为进程内 `main(raw)`，保留真实子进程 `bsim()` direct-entry 退出码 2 冒烟（含 `--out` 无值不创建 `true` 文件、destructive 不回退环境 `DSH_HOME`），总耗时由 **39.86s → 5.92s（6.7× 提速，< 8s）**，`M15` 实测 KILLED（commit `ceae10b2`）
- AC2: `tests/helpers/bundle/advance.mjs` 新增 `decisionReviewedViaCli` 与进程内 `advanceTemplateInProcess` 模板克隆基础设施；改造 `candidate-plan.e2e.mjs`（13.05s → **1.48s**）、`iteration-binding.e2e.mjs`（12.68s → **1.20s**）、`failure-rerun.e2e.mjs`（10.94s → **1.09s**）、`research.e2e.mjs`（10.84s → **2.33s**）、`human-control.e2e.mjs`（8.72s → **1.70s**），5 文件总耗时由 **56.23s → 7.80s（7.2× 提速，< 20s）**，`M23` 实测 KILLED（commit `ceae10b2`）；并顺带优化高耗时关键路径 `tests/cli/lifecycle.e2e.mjs` 与 `tests/cli/setup.e2e.mjs`（commit `d95a645e`），补齐 `tests/contracts/defensive-coverage.spec.mjs` 进程内确定性覆盖 `ledger.mjs` 已确认候选集拒绝分支（commit `341fc4e1`）
- AC3: `tests/lib/gates/grammar-corpus.spec.mjs` 缓存 `baseline(gate)` / `closedRun()` / `runBriefWrite()` 模板目录并在 `finally` 还原单文件覆写，耗时由 **10.26s → 0.81s（12.7× 提速，< 3s）**，全部文法变异体（`M2, M5, M6, M7, M11, M12, M13, M14`）实测 KILLED（commit `ceae10b2`）
- AC4: 目标 8 个套件合计耗时由 **106.35s → 14.53s（-91.82s，7.3× 提速）**；全量 `pnpm test` 207 suites / 1,878 cases 0 fail / 0 skip（在宿主机高负载 load avg 32–44 环境下 `pnpm test:coverage` 仍由 186.6s 降至 92–114s）；`pnpm test:mutants` 54/54 100% KILLED；`pnpm test:coverage`（host 96 + client 31）双绿；`pnpm verify`（21/21）、`pnpm openspec:check`、`pnpm typecheck` 全部通过
- AC5: 工作树干净提交，本卡经 `pnpm backlog:move 2026-11-29-e2e-demotion-and-fixture-cloning --status 已结` 归档收口

## 落地关联

- change: none (direct: test fixture cloning and in-process CLI-matrix demotion with zero product contract change)
