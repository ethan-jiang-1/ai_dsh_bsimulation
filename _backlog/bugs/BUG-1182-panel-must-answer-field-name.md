---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-state-gates-truth
family: duplicated-rule-owner
---

# BUG-1182: Panel gate requires must_answer while the spec names must_answer_questions

## 症状

`openspec/specs/artifacts/expert-panel/spec.md` 要求 `must_answer_questions`；照 spec 写的 verdict 被判
`cfo.json missing must_answer`（×3）。写 `must_answer` 而没有 `must_answer_questions` 的反而通过。

```text
panel with writer key must_answer: true
panel with spec key must_answer_questions: false [
  'cfo.json missing must_answer', 'cmo.json missing must_answer', 'ops.json missing must_answer' ]
```

## 根因

`gates/panel.ts` 的 `VERDICT_KEYS` / `NON_EMPTY_ARRAYS` 与 template 用 `must_answer`；spec 的字段名在
别处不出现。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f6-panel-must-answer-field-name.ts
```

## 本该红的检查

`tests/helpers/bundle/panel.ts` 写 `must_answer`；没有测试读 spec 的字段。

## 修复编组

- 编组: cluster
- 共同契约: State, decision ledger and gate truth: append boundaries are line-safe, gates read the effective schema and header-named columns, only confirmed decisions count, the spec panel field name is accepted, --json failures stay structured, and optional state fields are validated.
- 同组: BUG-1177, BUG-1178, BUG-1179, BUG-1180, BUG-1181, BUG-1182, BUG-1183, BUG-1184
- 类别: duplicated-rule-owner
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/gates/round8-state-gates-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— spec 字段名与 gate 一致（或 gate 接受 spec 名）。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts`
- `openspec/specs/artifacts/expert-panel/spec.md`
- 来源：Round 8 state-gates-cli hunter。
