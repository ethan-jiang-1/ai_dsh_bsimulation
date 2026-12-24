---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
---

# BUG-1184: validateState never validates comparison_round: string passes and +1 writes 31

## 症状

`docs/architecture/run-state.md` 说 `comparison_round` 是 integer >= 1。`comparison_round: "3"` 通过
`readState`；`bsim decide --type candidate_selection --option select --candidates C1,C2` 成功并写出
`"31"`。之后 `structure` / `pev` 把它当 absent，`plan` 的 `>= 1` 却把它当 true——caller 分歧。

```text
readState accepts comparison_round: "3"
decide status 0
comparison_round after select: "31"
```

## 根因

`state.ts` 的 `validateState` 校验了每个文档化字段，唯独漏 `comparison_round`；`ledger.ts` 做
`(next.comparison_round ?? 0) + 1` 无检查。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f8-comparison-round-validation.ts
```

## 本该红的检查

state-validation 测试只覆盖 phase/status/active_candidate 组合。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 非整数 comparison_round 必须被 validateState 拒。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts`
- 来源：Round 8 state-gates-cli hunter。
