# Proposal: 2026-12-21-round3-dev-tooling-truth

## Why

Round 3 动态猎虫新报 5 张工具链卡（BUG-923..927；3 P1、2 P2），共享一条规则：

> **仓库工具链只报告实际跑过的东西，不静默放宽 baseline，不改写归档历史。**

- **BUG-923** `openspec:archive <change> --issue <archived-bug>`（link-only，无 `--close`）改写冻结归档卡的 `fix:`。
- **BUG-924** `run-silent.sh --timeout` 只杀直接子进程；grandchild 在 exit 124 后仍活着。
- **BUG-925** `mutants --changed-since` 用 rename-detecting `git diff --name-only`：改名后选 0 个 mutant，exit 0。
- **BUG-926** `coverage:gate --update` 接受 1 文件 lcov，删掉 120 条 per-file ledger，exit 0；baseline-guard 不报。
- **BUG-927** `checks/test/run.ts --lane A --lane B` 忽略过滤，跑全部 lane（含 e2e/entry）。

## 可观察断言

- 入口: `pnpm openspec:archive` / `tools/dev/run-silent.sh` / `pnpm test:mutants` / `pnpm coverage:gate` / `checks/test/run.ts`
- 看到: 5 条永久回归通过；工具只报告实际跑过/实际存在的证据，不静默删 baseline，不改归档历史
- 反例: 回退任一卡的修复 hunk → 该卡永久回归变红（`pnpm backlog:prove-red <card>` RED→GREEN）

## What Changes

- **BUG-923**：`closeout()` 在任何 `--issue` 分支先拒 archived card；linkCard 不碰归档卡。
- **BUG-924**：`run-silent.sh --timeout` 用独立 process group / `setsid` + group kill，grandchild 一并终止。
- **BUG-925**：`mutants --changed-since` 的 git diff 禁 rename 检测（旧+新路径都进选择）。
- **BUG-926**：`coverage --update` 对不完整 lcov fail closed（不动 ledger）；`baseline-guard` 报 per-file 条目删除。
- **BUG-927**：`checks/test/run.ts` 多 `--lane` 只把选中的 lane 文件交给 vitest。
- 明确不做：不改 `vendor/dsh`；不改产品 spec（本 change 是 skip_specs，不触 shipped pack）；不做 drive-by 重构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/openspec/archive-change.ts`, `tools/backlog/move.ts`, `tools/dev/run-silent.sh`, `checks/mutants/run.ts`, `checks/verify/coverage.ts`, `checks/quality/coverage-gate.ts`, `checks/quality/baseline-guard.ts`, `checks/test/run.ts`; tests under `tests/checks/**`
- Compatibility: 工具链行为更严格（不改产品契约）；正常 archive/coverage/mutants/runner 路径保持
- Acceptance: 5 条永久回归（design.md Bug cluster 表）；`pnpm test:checks`、`pnpm verify:closeout` 全绿；5 张卡各自 `prove-red` RED→GREEN

## Decomposition

- source_issue: `BUG-923-archive-link-rewrites-archived-card-fix`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-924-run-silent-timeout-orphan-children`, `BUG-925-mutants-changed-since-rename-miss`, `BUG-926-coverage-update-partial-ledger-delete`, `BUG-927-runner-multilane-filter-ignored`
- why_this_many: 用户要求 change 数压到最少；5 张卡共享「工具链只报告实际跑过/实际存在的证据、不静默放宽、不改归档历史」这一规则，owner 是同一组 `tools/`+`checks/` 工具。
- not_split_because: 5 个机制都归约到同一「tooling truth」不变量；拆成 5 个 change 会把成本乘 5，与用户要求相反。
- landing_order: 1/1

## Change Focus

- primary owner: `tools/openspec/archive-change.ts`
- seam: gate
- bounded question: 5 个工具链入口是否都只报告实际跑过/实际存在的证据，不静默放宽 baseline，不改归档历史？
- adjacent contracts: `docs/engineering/testing.md`, `_backlog/_archive/AGENTS.md`, `_backlog/AGENTS.md`, `docs/engineering/dev-loop.md`
- evidence seam: `tests/checks/**`（openspec / dev / quality / test）
- not in scope: `vendor/dsh`；产品 spec 条款；Round 3 其他 cluster；drive-by refactor
- triggered policies: `openspec/rejected/repo.md` R-030/R-054, `openspec/rejected/platform.md` R-001 (checked; no route revived)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/openspec/archive-change.ts`
- discovery entry: `tests/checks/openspec/archive-change.test.ts`
- earliest capture layer: `tests/checks/openspec/archive-change.test.ts`
