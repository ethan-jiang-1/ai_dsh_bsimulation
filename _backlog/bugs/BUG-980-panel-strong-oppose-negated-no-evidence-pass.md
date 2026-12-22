---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-panel-negation
---

# BUG-980: `panel.ts` `strong_oppose` H1-option check passes on negated `"No evidence"` in unrelated section

## 症状

三席一致给出 `strong_oppose` 且 `PANEL.md` 的 `Conditions` 明确写 `None; abandon completely.`（未提供任何 H1 选项：补证据、重跑、有条件推进）时，只要 `Unanswered` 等无关段落中出现 `"No evidence exists for this market."`，`runGate(runDir, 'panel')` 仍返回 `ok: true, errors: []`。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.ts` 的 `checkChairConsistency` 使用 `!/evidence|rerun|re-?run|conditional|证据|重跑|有条件/.test(text.toLowerCase())` 对整个 `PANEL.md` 原文做子串匹配，既未限制在 H1 选项/条件相关内容中，也未排除否定语义（如 `no evidence`）。

Boundary：在 `Conditions` / 决议选项中真实提供补证据、重跑或有条件推进选项的 `strong_oppose` 面板必须继续通过。

## 复现

创建三席全为 `strong_oppose` 的 `stress_test` case，`panel/PANEL.md` 写入：

```markdown
# PANEL

Consensus: All seats strongly oppose.
Dissent: none.
Conditions: None; abandon completely.
Unanswered: No evidence exists for this market.
```

执行 `runGate(runDir, 'panel')`：
- 观察：`ok=true, errors=[]`
- 预期：`ok=false`，报错 `PANEL has a strong_oppose verdict but surfaces no H1 option (more evidence, rerun, or conditional progression)`

## 本该红的检查

`BUG-738` 仅把该检查移到一致 verdict 早退之前，未收紧正则对全文与否定词 `no evidence` 的误放行。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects strong_oppose when only negated evidence appears in Unanswered`

## 红绿证据

待调查与修复。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/panel.ts` (`checkChairConsistency`)
- `tests/lib/gates/artifact-gates.spec.ts`
