---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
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

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— `--write --json` 的失败必须输出结构化 JSON。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/brief.ts`
- 来源：Round 8 state-gates-cli hunter（BUG-1084 residual）。
