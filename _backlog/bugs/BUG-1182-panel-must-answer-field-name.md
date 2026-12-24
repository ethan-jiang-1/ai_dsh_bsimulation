---
status: 调查中
opened: 2026-12-25
severity: P2
source: contract
fix: none
family: none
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

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— spec 字段名与 gate 一致（或 gate 接受 spec 名）。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts`
- `openspec/specs/artifacts/expert-panel/spec.md`
- 来源：Round 8 state-gates-cli hunter。
