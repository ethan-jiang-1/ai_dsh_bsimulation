---
status: 修就绪
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
---

# BUG-884: writeBrief accepts an ask option label pending: … that checkBrief then rejects as a placeholder

## 症状

reviewed v12 case 的 brief 把 `ask.options[1].label` 设为 `pending: x`，`writeBrief` 返回 `ok:true` 并提交；紧接着 `checkBrief` 返回：

```text
checkBrief {"ok":false,"errors":["ASSESSMENT.md brief region still has a placeholder: - pending: x — cap 13.3k (protocol: finalize)"]}
checkAssessment=true
```

`(pending: x)`、`pending:` 也一样。写者成功却写出自己 gate 判红的简报。违反 decision-brief spec「bsim brief --write SHALL render every row field … so rendered tables round-trip through checkBrief」与「gate SHALL reject placeholders」。语料 2,430 次尝试中 1,935 次接受、4 次失败（只此字段）。

## 根因

`validateBrief` 的占位符谓词（`isPlaceholderText` / `INLINE_PLACEHOLDER`）不标 `pending: x`；而 `checkBrief.isPlaceholderLine` 用 `PLACEHOLDER_LINE` 的 `/^(?:\*|-\s*)?(?:…|pending:.*|\(pending:.*\)|…)$/i`，渲染出的 option 行 `- pending: x — … (protocol: finalize)` 正好命中。Round 1 的 writeBrief 修复只处理了 `gaps[].gap`，没覆盖 `ask.options[].label`。

## 复现

`pnpm exec tsx runtime/round2-hunt/owner-pair-roundtrip/poc-brief-pending-label.ts`

（reviewed v12 case，sampleBrief，`ask.options[1].label='pending: x'`，writeBrief → checkBrief）

## 本该红的检查

Round 1 的 writeBrief→checkBrief 语料缺 placeholder 形状的单行字符串；option[0] 被 `ask.recommended` 耦合遮住，只测到 option[1]。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/round2-brief-roundtrip.spec.ts :: `writeBrief refuses or escapes a pending: ask option label`
- 必须保持：正常 option label 与 `ask.recommended` 的引用。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts`（`validateBrief` / placeholder 谓词）
- `packages/bizsim-pack/src/lib/brief-render.ts`（`writeBrief`）
- `packages/bizsim-pack/src/lib/gates/brief.ts`（`isPlaceholderLine`）
- 契约：`openspec/specs/artifacts/decision-brief/spec.md`
