---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-state-gates-truth
family: cli-flag-contract
---

# BUG-1183: bsim brief --write --json exits 2 with empty stdout on error (BUG-1084 residual)

## 症状

`bsim brief <run> --write --json` 在没有 `assessment/DECISION.json` 时 exit 2、`stdout: ""`、
stderr `bsim: assessment/DECISION.json is missing`。read-mode 的 `--json` 已由 BUG-1084 修过；
共享契约要求 `--json` 失败也输出结构化 JSON。

```text
status: 2 stdout: "" stderr: "bsim: assessment/DECISION.json is missing\n"
```

## 根因

`scripts/bsim/commands/brief.ts` 在 `if (flags.json)` 写出之前 `if (!result.ok) throw`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f7-brief-write-json-empty-stdout.ts
```

## 本该红的检查

BUG-1084 的回归只覆盖 read mode。

## 修复编组

- 编组: cluster
- 共同契约: State, decision ledger and gate truth: append boundaries are line-safe, gates read the effective schema and header-named columns, only confirmed decisions count, the spec panel field name is accepted, --json failures stay structured, and optional state fields are validated.
- 同组: BUG-1177, BUG-1178, BUG-1179, BUG-1180, BUG-1181, BUG-1182, BUG-1183, BUG-1184
- 类别: cli-flag-contract
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/gates/round8-state-gates-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— `--write --json` 的失败必须输出结构化 JSON。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/brief.ts`
- 来源：Round 8 state-gates-cli hunter（BUG-1084 residual）。
