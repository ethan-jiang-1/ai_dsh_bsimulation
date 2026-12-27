---
status: 已结
opened: 2026-12-27
type: Task
review: agent
reviewed: 2026-12-27
reviewer: subagent:3986633c-5679-481c-be17-09e0ae1751a1
review_note: AC1: checks/quality/coverage-baseline.json registered 17 new host (<=8) and 7 new client (<=12) files; AC2: pnpm check:baseline-guard -- --base ee3b924c PASS with zero existing ceilings raised and zero floors lowered; AC3: runtime/reports/verify/2026-12-27T15-37-25-275Z.json PASS (32 gates) and pnpm test:coverage PASS (host 144/144, client 55/55); review fixes 45a397c6
---

# Issue: coverage-ledger-zero-relaxation-parity

## 问题与期望结果

`pnpm test:coverage` 在 Wave 2 之前实测报出 host 36 项、client 12 项误差：33 个新增文件未登记进 `checks/quality/coverage-baseline.json`（其中 6 个 host 新文件未覆盖行 `> 8`、2 个 client 新文件未覆盖行 `> 12`），另有 19 个既有 host 文件与 5 个既有 client 文件超出原 `maxUncovered` 上限。

期望：
- 零松弛（绝不使用 `BSIM_ALLOW_BASELINE_RELAX`，绝不抬高任何既有文件 `maxUncovered` 或降低任何下限）补齐高质量行为测试（或在确认死分支时清理死代码）。
- 将全部新增 host 与 client 文件登记入 `checks/quality/coverage-baseline.json`（每个新文件 `maxUncovered <= NEW_FILE_MAX_UNCOVERED`）。
- 实跑 `pnpm test:coverage`（host 0 误差、client 0 误差）、`pnpm check:baseline-guard -- --base HEAD` 与 `pnpm verify --strict-warnings` 全绿。

## 当前情况

- `checks/quality/coverage-baseline.json` 上次更新为 `0cecc6d7`（2026-12-14）。
- 正在等待 post-Wave-3 `pnpm test:coverage` 输出精确未覆盖行号清单。

## 未决问题

无。

## 下一步

通过 `--no-spec` 变更 `coverage-ledger-zero-relaxation-parity` 落地，经独立评审后归档。

## 方案与取舍

- 已核查 `openspec/rejected/`：`R-053`（CI 禁用 `test:coverage`，仅手动与 `release:preflight` 默认运行）。
- 禁止伪造假上下文 `makePluginCtx`/`elementReact` 测试；优先针对真实未覆盖分支与错误路径写行为测试（纯单测 / 组件渲染测试）。

## OpenSpec 落点

- capability: none: test coverage ledger parity without baseline relaxation (`seam: gate`)
- 入口: `pnpm test:coverage` / `checks/quality/coverage-baseline.json` / `pnpm check:baseline-guard`
- 看到: `pnpm test:coverage` host 与 client 均 0 误差通过，`baseline-guard` 零松弛通过。
- 反例: 任一既有文件 `maxUncovered` 被抬高或任一新文件超出 `NEW_FILE_MAX_UNCOVERED` 即红。
- 证据面: `pnpm test:coverage`、`pnpm check:baseline-guard -- --base HEAD`、`pnpm verify --strict-warnings`
- 明确不做: 不修改 `vendor/dsh`、不在 CI 启用 `test:coverage`（`R-053`）、不放宽任何阈值。

## 验收标准

- AC1: 全部未登记新增 host/client 文件均低于 `NEW_FILE_MAX_UNCOVERED`（host `<= 8`、client `<= 12`）并登记入 `checks/quality/coverage-baseline.json`。
- AC2: 全部既有 host/client 文件未覆盖行均不高于原有 `maxUncovered` 上限，且零使用 `BSIM_ALLOW_BASELINE_RELAX`、零抬高上限、零降低下限。
- AC3: `pnpm test:coverage`、`pnpm check:baseline-guard -- --base HEAD` 与 `pnpm verify --strict-warnings` 全部 PASS。

## Change map

- change_count: 1
- changes: `coverage-ledger-zero-relaxation-parity`
- why_this_many: Single `seam: gate` change closing the entire post-Wave-3 coverage ledger with zero relaxation.
- not_split_because: One `coverage-baseline.json` update verified by one full `pnpm test:coverage` run avoids repeated expensive full-coverage cycles.
- landing_order: 4

## 落地关联

- change: `coverage-ledger-zero-relaxation-parity` (archived 2026-12-27)
