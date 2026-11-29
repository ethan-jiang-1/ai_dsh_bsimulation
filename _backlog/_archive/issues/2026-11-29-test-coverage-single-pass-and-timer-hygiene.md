---
status: 已结
opened: 2026-11-29
type: Task
review: skipped
reviewed: 2026-11-29
reviewer: agent
review_note: 0-change test/coverage/CI hygiene; AC1: checks/test/run.mjs; AC2: checks/quality/coverage-baseline.json; AC3: tests/contracts/cockpit-settings-client.spec.mjs; AC4: pnpm verify + pnpm test:coverage; AC5: _backlog/issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md
---

# Issue: 单跑双算覆盖率门禁、修红覆盖率账本并清除测试裸 setTimeout

## 问题与期望结果

上游实证研究：[test-asset-rationality-and-dsh-native](../../research/2026-11-29-test-asset-rationality-and-dsh-native/README.md)（[Spike 4 实测](../../research/2026-11-29-test-asset-rationality-and-dsh-native/2026-11-29-dsh-spikes-and-owner-plan.md)）。

当前测试与 CI 流水线存在三处直接拖累可靠性与交付速度的硬伤：
1. **CI 覆盖率门禁已红**：`checks/quality/coverage-baseline.json` 自 `d733fe82` 起滞后 75 个提交，当前 `pnpm test:coverage`（host 9 错）与 `pnpm test:coverage:client`（client 8 错）在 CI 必红（尽管主机分支覆盖 86.31% > 85.5%、客户端 78.51% > 66%）。
2. **CI 双倍覆盖率空转**：`.github/workflows/release-canary.yml` 连续运行 `pnpm test:coverage`（~122s）与 `pnpm test:coverage:client`（~97s），把全部 206 个套件跑了两遍 c8，仅因 `checks/test/run.mjs` 把 Node CLI 的 `--test-coverage-branches=85.5` 写死在 host 采集参数里才被迫拆跑。
3. **测试套件残留多处裸 `setTimeout` 等待**：`tests/contracts/cockpit-settings-client.spec.mjs` 含 6 处 `320–650ms` 裸 sleep（累计 3.51s 纯空等），加上 `cockpit-cases-client.spec.mjs:373`、`defensive-coverage.spec.mjs:497` 等，在高并发全跑下构成与此前 `b3ade2c0` 同类的定时竞态抖动源。

期望结果：
- 覆盖率改为**单次全量采集 `lcov.info` + 双作用域门禁校验（host 85.5% + client 66%）**，零覆盖损失且单次 CI 省 ~97s；
- 本分支高风险未覆盖分支补齐后刷新 `checks/quality/coverage-baseline.json`，`pnpm test:coverage` 与 `pnpm test:coverage:client` 均 100% 转绿；
- 清除 `cockpit-settings-client.spec.mjs` 等进程内 spec 的裸 `setTimeout` 竞态等待，改用 Node 22 原生 `t.mock.timers` 或事件 Promise 同步。

## 当前情况

- 依赖顺序：**顺位 1 / 4**（前置修红基础；后续 3 张卡都依赖绿色覆盖率与无抖动测试底座）。
- 实测：`checks/verify/coverage.mjs` 与 `checks/quality/coverage-gate.mjs` 已支持按 `scope`（`files` / `client`）从任意 `--lcov` 文件独立计算分支底线（85.5% / 66%）与逐文件 `maxUncovered`。
- 约束守卫：`tests/checks/test/coverage-scope.test.mjs` 校验 `package.json` 与 `checks/test/run.mjs` 的覆盖率脚本约定，改造时必须同步更新并通过该政策测试。

## 未决问题

无（技术方案已在 Spike 4 经实测确认）。

## 下一步

按 `## 方案与取舍` 顺序落地，跑绿全部验证命令并按 `AC1..AC5` 逐项核销后关闭本卡，随后推进顺位 2 卡 [dsh-agent-loop-host-harness-and-mutant-blindspots](../../issues/2026-11-29-dsh-agent-loop-host-harness-and-mutant-blindspots.md)。

## 方案与取舍

### 1. 单跑双算覆盖率改造
- 调整 `checks/test/run.mjs`：`--all --coverage` 单次采集覆盖全部 `packages/bizsim-pack/**`（继续排除 `**/bsim-data-*/**` 与构建产物 `packages/bizsim-pack/client/**`），写入 `runtime/reports/test/lcov.info`；保留 `--client` 兼容或让 `checks/verify/coverage.mjs --client` 默认读取统一 `lcov.info`（同时兼容 `--lcov` 显式传参）。
- 调整 `package.json` 与 `.github/workflows/release-canary.yml`：`posttest:coverage` 一次连续执行 host + client 两个 `checks/verify/coverage.mjs` 门禁（各 ~50ms）；CI `keyless` 作业只跑一次 `pnpm test:coverage` 即可完成双作用域强制校验（不再把 206 套件跑两遍）；保留 `pnpm test:coverage:client` 脚本向后兼容。
- 同步更新 `tests/checks/test/coverage-scope.test.mjs` 与 `docs/engineering/testing.md`（若文案引用双跑）并通过全量 `pnpm test:checks`。

### 2. 覆盖率账本修红（先补高价值缺口，再刷账本）
- 检查 `checks/verify/coverage.mjs` 报出的 host 9 错与 client 8 错：对明显的高风险防御分支（如 `src/lib/trajectory-diagnose.mjs`、`src/cockpit/studio.mjs`、`src/host/default-workspace.mjs`、`src/client/studio-store.mjs`、`src/client/surfaces/doc-actions.mjs`）优先补少量精准 `.spec.mjs` 用例提升覆盖；
- **严禁调低** `branchFloor`（85.5）或 `clientBranchFloor`（66），严禁把未覆盖大文件塞进 `exempt`；
- 运行 `pnpm coverage:gate --update` 与 `pnpm coverage:gate --client --update` 刷新 `checks/quality/coverage-baseline.json`，并人工审阅 diff 确保仅记录合理基线。

### 3. 清除进程内测试的裸 `setTimeout` 等待
- 优先改造 `tests/contracts/cockpit-settings-client.spec.mjs` 中的 6 处 `320–650ms` 裸 sleep（改用 Node 22 原生 `t.mock.timers.enable({ apis: ['setTimeout'] })` + `t.mock.timers.tick(...)` 或事件 Promise），以及 `tests/contracts/cockpit-cases-client.spec.mjs:373` 与 `tests/contracts/defensive-coverage.spec.mjs:497`。
- **不硬改真实进程锁/轮询测试**：`tests/lib/run/state.e2e.mjs` 的子进程持锁 holder 与 `tests/evidence/recorded-turn-replay.e2e.mjs` 的启动轮询属于合理超时轮询，保持不动。

### 4. 防偏航护栏（`/goal` 执行纪律）
- **严禁改动 `vendor/dsh/`**；始终 `source tools/dev/env.sh` 在隔离 `DSH_HOME=runtime/harness-home` 下执行；
- 若新增或增减了测试文件/用例数，必须执行 `pnpm test:census` 更新 `checks/test/suite-census.json`；
- 本卡不改 `packages/bizsim-pack/src/` 生产代码，因此不应触发 `_dist/` 或 `mutants/baseline.json` 漂移（若确有极小导出调整，必须按三步节奏重跑 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline`）；
- 收口前必须以独立审查或完整命令输出核销 `AC1..AC5`，并在 `## 落地关联` 写入 `- change: none (test/tooling/CI coverage & timer hygiene)` 后调用 `pnpm backlog:move` 关闭。

## 验收标准

- **AC1（单跑双算 CI 提速）**：`pnpm test:coverage` 单次全量执行后，`posttest:coverage` 同时校验 host（≥85.5%）与 client（≥66%）两个作用域并全绿；`.github/workflows/release-canary.yml` 不再对 206 套件重复执行两次全量 c8。
- **AC2（双覆盖率门禁转绿）**：`pnpm test:coverage`（含 host + client 双账本）与 `pnpm test:checks` 均 exit 0，且 `branchFloor`（85.5）与 `clientBranchFloor`（66）未被下调。
- **AC3（清除 spec 裸 sleep）**：`tests/contracts/cockpit-settings-client.spec.mjs` 0 处 `300ms+` 裸 `setTimeout` 空等，该单文件耗时下降 ≥ 3 秒，且连跑 3 次 100% 通过。
- **AC4（零回归全门禁）**：`pnpm verify`（21/21）、`pnpm test`（0 fail, 0 skip）、`pnpm openspec:check`、`pnpm typecheck` 全部通过。
- **AC5（收口规范）**：工作树干净、`vendor/dsh` 零变更，本卡通过 `pnpm backlog:move` 归档为 `已结` 且逐项列出 `AC1..AC5` 实证坐标。

## Change map
- change_count: 0
- changes: none
- why_this_many: direct: pure test runner, coverage ledger, CI workflow, and test-timer hygiene with zero product requirement or spec behavior change
- not_split_because: coverage runner, baseline refresh, and spec timer cleanup share the same test-green foundation and land cleanly as one small verified sequence
- landing_order: 1 of 4 (prerequisite green foundation before Cards 2–4)

## 落地关联
- change: none (direct test runner, coverage ledger, CI workflow, and spec timer hygiene)
- AC1: checks/test/run.mjs, checks/quality/coverage-gate.mjs, checks/verify/coverage.mjs, package.json, .github/workflows/release-canary.yml (`pnpm test:coverage` 72.2s single-pass PASS host 96 + client 31)
- AC2: checks/quality/coverage-baseline.json, tests/contracts/defensive-coverage.spec.mjs, tests/checks/quality/coverage-gate.test.mjs (`branchFloor: 85.5`, `clientBranchFloor: 66` preserved)
- AC3: tests/contracts/cockpit-settings-client.spec.mjs, tests/contracts/cockpit-cases-client.spec.mjs, tests/contracts/defensive-coverage.spec.mjs (`node --test tests/contracts/cockpit-settings-client.spec.mjs` 3x 107-135ms, 0 bare sleeps)
- AC4: `pnpm verify` (21/21), `pnpm test:coverage` (0 fail / 0 skip), `pnpm openspec:check`, `pnpm typecheck`
- AC5: _backlog/issues/2026-11-29-test-coverage-single-pass-and-timer-hygiene.md (`pnpm backlog:move`, `git status --short` clean, `vendor/dsh` untouched)
