---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-036: 候选路线 H2 在 reviewed 就被接受

## 症状

decision_review 在 `reviewed` 阶段、`review_route candidates`、有 active C1 时，
`bsim decide --type candidate_disposition --option adopt` **退出 0** 并追加：

```text
| DEC-005 | candidate_disposition | reviewed | adopt | C1 | operator | confirmed |  |
```

也就是 H2 在验证之前就被记录；后续 final/structure gate 会把它当成有效 disposition。
spec 的候选路线要求 H2 只能在 `validated`。

## 根因

`packages/bizsim-pack/src/lib/ledger.mjs:72` 把 `candidate_disposition` 的允许 phase
写成 `['reviewed','validated']`；`:175-215` 只检查 active candidate / finalize，没有
“review_route 是 candidates 时必须 validated”的分支。general H2 的 reviewed 允许
在候选路线上被 spec 的特定要求收窄，代码没有收窄。

## 复现

```sh
node runtime/tmp/explore/audit-cli/repro-h2-before-validation.mjs
# H2 adopt at reviewed (candidate route): exit=0 stdout="DEC-005"
# row: | DEC-005 | candidate_disposition | reviewed | adopt | C1 | ...
```

## 本该红的检查

`tests/cli/frame-decision.e2e.mjs` / ledger 测试只覆盖“错误 phase 被拒”，没有覆盖
reviewed + route candidates 这个特定组合。

## 修好判据

- 永久回归: tests/lib/state/h2-no-candidate.e2e.mjs :: a candidate-route H2 before validated fails without a row。
- ledger 在 `review_route` 最新行为 `candidates` 时，把 candidate_disposition 的
  允许 phase 收窄为 `validated`；非候选路线保持 reviewed|validated。
- 失败时不追加行、不改 status。

## 修复关联

- 期望 `fix: direct`（ledger 的 phase guard）。
- oracle：`openspec/specs/run-protocol/spec.md:331`、`:369-371`；D14。
- 证据（2026-11-14，direct）: `tests/lib/state/h2-no-candidate.e2e.mjs` :: a candidate-route H2 before validated fails without a row 先红后绿；`pnpm test` 全lane通过。
