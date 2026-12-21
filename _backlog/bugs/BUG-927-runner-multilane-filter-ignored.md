---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-dev-tooling-truth
family: round3-dev-tooling-truth
---

# BUG-927: checks/test/run.ts --lane A --lane B ignores the filter and runs every lane

## 症状

checks/test/run.ts:87 usage — "usage: tsx checks/test/run.ts [--all | --lane <id>]..." (the --lane flag is repeatable); docs/engineering/testing.md:35-38 — the runner "discovers the tree, assigns each suite to exactly one lane" and `pnpm test:spec` / `test:checks` select a lane.

`--lane spec --lane checks` on a 4-suite fixture hands all four lane files (e2e + entry included) to vitest while the summary prints `(spec=1 checks=1)`. Observed the files handed to vitest included tests/e2e/c.e2e.ts and tests/entry/d.entry.ts; exit 0.

## 根因

`checks/test/run.ts` L592-595: `const targets = options.coverage || selected.length > 1 || !firstSelected ? files.map(entry => entry.rel) : (byLane.get(firstSelected) ?? [])`. `files` is the full discovery result, not the union of selected lanes, so any multi-lane request (or --coverage) drops the filter; the summary still prints the selected-lane counts.

## 复现

`bash runtime/round3-hunt/dev-tooling/probe-runner-multilane-filter.sh`

## 本该红的检查

No test invokes the runner with more than one --lane (executed-guard / suite-discovery use a single lane). Add a fixture test with two --lane flags asserting only those lanes' files are handed to the child runner.

## 修复编组

- 编组: cluster
- 共同契约: 仓库工具链只报告实际跑过的东西，不静默放宽 baseline，不改写归档历史。
- 同组: BUG-923-archive-link-rewrites-archived-card-fix
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/checks/test/suite-discovery.test.ts :: multiple --lane flags run only the selected lanes
- 必须保持：Single-lane and --all selection stay as today.

## 红绿证据

未修（调查中）。

## 修复关联

- `checks/test/run.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

