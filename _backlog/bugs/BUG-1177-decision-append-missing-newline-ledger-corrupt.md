---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-state-gates-truth
family: state-precondition-omitted
---

# BUG-1177: Appending to a ledger without a trailing newline merges the new row and corrupts the ledger

## 症状

`decisions/DECISIONS.md`（或 `human/FEEDBACK.md`）缺末尾换行时，`appendDecision` 返回 `DEC-001` 并设
`state.active_decision`，但新行被拼在 delimiter 行后面；此后 `decisionRows()` / `pendingBlockRequest()`
抛 `G12: table under document header has no delimiter row`。期望 append 从新行开始（G2 只规范化 EOL，
不要求 trailing newline）。0 字节既有 ledger 也不会补 header（header 只在文件不存在时用）。

```text
tail before: "note |\n|---|---|---|---|---|---|---|---|"
appendDecision returned DEC-001 | state.active_decision = DEC-001
tail after: "|---|---|---|---|---|---|| DEC-001 | frame_run | intake | confirm | ... |\n"
decisionRows threw: G12: table under document header has no delimiter row
```

## 根因

`packages/bizsim-pack/src/lib/write.ts` 的 append 分支直接
`` `${prior ?? original ?? entry.header ?? ''}${body}` `` 拼接；`appendContained` 也直接 `fs.writeSync`。
影响 decisions、FEEDBACK、checks、journal。边界：以换行结尾的 ledger append 正常。

owner: `packages/bizsim-pack/src/lib/write.ts`（append 分支）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f1-append-missing-newline.ts
```

## 本该红的检查

grammar corpus / append 测试都从模板（末尾 `\n`）或不存在文件开始。

## 修复编组

- 编组: cluster
- 共同契约: State, decision ledger and gate truth: append boundaries are line-safe, gates read the effective schema and header-named columns, only confirmed decisions count, the spec panel field name is accepted, --json failures stay structured, and optional state fields are validated.
- 同组: BUG-1177, BUG-1178, BUG-1179, BUG-1180, BUG-1181, BUG-1182, BUG-1183, BUG-1184
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/gates/round8-state-gates-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 无末尾换行的 ledger append 后 `decisionRows()` 仍可解析。
- 保持绿色: 有换行 / 新文件的 append 不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/write.ts`
- 来源：Round 8 state-gates-cli hunter。
