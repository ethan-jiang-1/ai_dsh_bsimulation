---
status: 已修
opened: 2026-11-13
severity: P1
fix: 2026-11-14-candidate-set-validated
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Diff reviewed against the card's 根因/修好判据; the set-aware plan gate and set-member H2 are covered by the named e2e; full test, coverage, and verify:fast green.
---

# BUG-037: 2-3 成员候选集永远到不了 validated/H2

## 症状

一个 spec 支持的 2–3 成员候选集在 `candidates` 阶段通过 PEV gate 后，无法进入
`validated`，也无法记录 H2：

```text
select C1,C2: exit=0
route candidates: exit=0
advance candidates: exit=0
pev gate: exit=0
advance validated (2-member set): exit=2
  bsim: gates failed [plan]: plan: plan gate needs an active candidate; select one first
after attempted advance: { phase: 'candidates', active_candidate: null, comparison_round: 1 }
```

单成员 `--candidates C1` 能 work，因为 ledger 会设置 active slot；多成员按设计不设
单槽，于是 plan gate 的 active-candidate 假设把它挡死。

## 根因

- `packages/bizsim-pack/src/lib/ledger.mjs:225-229`：多成员 set 只写
  `comparison_round`，**不写** `active_candidate`；
- `packages/bizsim-pack/src/lib/gates/plan.mjs:70-71`：plan gate 无条件要求
  `state.active_candidate`，不看 `comparison_round`/set；
- `packages/bizsim-pack/src/lib/ledger.mjs:196-203`：candidate_disposition 同样在
  `active_candidate` 为空时拒绝（除非 finalize），所以即使 phase 被强行推进到
  validated，H2 仍不可记录（`repro-set-h2.mjs`）。

## 复现

```sh
node runtime/tmp/explore/audit-cli/repro-set-validated.mjs
node runtime/tmp/explore/audit-cli/repro-set-h2.mjs
```

## 本该红的检查

现有测试覆盖 PEV gate、set state 与单成员路径，但没有“2 成员 set → validated →
H2”的端到端断言；plan gate 的单槽假设只在单成员场景被固定。

## 修好判据

- 永久回归: tests/lib/gates/comparison-round.e2e.mjs :: a confirmed multi-member set advances to validated and records H2
- 覆盖：C1/C2 各有 current-round pass，`check --gate pev` 绿，`advance --to validated` 绿，H2 对 set member 可记录。
- plan gate 在 `comparison_round >= 1` 且有 confirmed set 时按 set 校验（每成员
  有 current-round pass），不再要求单槽 active_candidate。
- candidate_disposition 接受 set member 在 validated 的 H2；不要求 active slot。

## 修复关联

- 期望 `fix: 2026-11-13-candidate-set-flow` 或 `fix: direct`（gate + ledger 两个
  单槽假设；建议一个 change，因为跨 gate/ledger）。
- oracle：`openspec/specs/run-protocol/spec.md:258`（per-member PEV）、`:275`
  （full set passes → H2）、`:331-334`（validated set-member H2）；
  `openspec/specs/run-gates/spec.md:210`。
