---
status: 调查中
opened: 2026-12-14
severity: P1
fix: none
family: none
---

# BUG-759: bsim pack renders a clean page for a brief the brief gate rejects on state-bound provenance

## 症状

冻结的 v12 案件上，`assessment/DECISION.json` 的 `provenance.source_basis_digest: null`（或 stale `source_iteration`）：

~~~text
bsim check <case> --gate brief
  FAIL brief - provenance.source_basis_digest: null does not match state 8291…
  FAIL brief - readiness not_ready: provenance.source_basis_digest: null does not match state …
bsim pack <case> --json
  { "degraded": false, "errors": [] }     <- 期望 degraded/errors
~~~

完整 `bsim pack` 页面正常渲染，没有降级提示。契约：`openspec/specs/artifacts/decision-brief/spec.md`「The decision pack renders one page and degrades explicitly」。

## 根因

`packages/bizsim-pack/src/lib/pack.ts` 调用 `validateBrief(brief, { runType: state.run_type })` 时没有传 `state`，因此 `brief-core.ts` 的两个 state-bound 校验（`source_iteration`、`source_basis_digest`）从不运行；注释「Any brief the gate would reject degrades the page explicitly」与实现不符。边界：与 state 无关的 brief 校验（schema/字段）必须继续；正常 brief 仍不降级。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F5-brief-gate exit=1（列出 provenance 不匹配）
# F5-pack-json exit=0 {"degraded":false,"errors":[]}
~~~

## 本该红的检查

gate-space：pack 的「与 gate 同参」面；BUG-742 只覆盖 validateBrief 返回的错误被吞，没有覆盖「调用方少传 state」。

## 修复编组

- 编组: solo
- 不并组: BUG-760（FINAL 目录的 brief gate 漏判，另一个读取器）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `bsim pack degrades a brief whose state-bound provenance the brief gate rejects`
- 边界: 正常 brief 的 pack 页面、schema 错误既有路径不变。

## 修复关联

`packages/bizsim-pack/src/lib/pack.ts`（`validateBrief` 调用）、`packages/bizsim-pack/src/lib/brief-core.ts`、`tests/lib/gates/artifact-gates.spec.ts`。
