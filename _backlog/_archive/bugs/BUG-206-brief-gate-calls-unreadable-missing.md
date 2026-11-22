---
status: 已修
opened: 2026-11-22
severity: P2
fix: brief-gate-unreadable
review: agent
reviewed: 2026-11-22
reviewer: subagent:38179c4f-6d1b-419d-baa5-288bd4ee2948
review_note: backlog:prove-red BUG-206-brief-gate-calls-unreadable-missing RED then GREEN; REVIEW PASS (subagent 38179c4f): the missing line is added only when briefStatus reports no read error, an absent brief still reports missing, field-invalid and legacy paths are unchanged, and the delta keeps both existing scenarios.
---

# BUG-206: the brief gate calls an unreadable brief missing

## 症状

`bsim check --gate brief` 对一个**存在但不可用**的 `assessment/DECISION.json`
（例如内容为 `null`）输出两条互相矛盾的行：

```
FAIL brief
  - assessment/DECISION.json: assessment/DECISION.json must contain a JSON object
  - assessment/DECISION.json is missing
```

第二行是假的：文件存在，只是不是 brief 对象。契约（cockpit “An unreadable brief is named
as unreadable”；run-gates 的读失败命名）要求把“读失败/形状非法”与“缺失”区分开。

## 根因

`packages/bizsim-pack/src/lib/gates/brief.mjs` 的 `checkBrief`：
`const status = briefStatus(runDir); errors.push(...status.errors);` 之后
`if (!status.brief) return { ..., errors: [...errors, 'assessment/DECISION.json is missing'] }`。
`briefStatus` 对“文件存在但顶层非对象”返回 `brief:null` + errors（W3 的 `readBrief` 抛
“must contain a JSON object”），于是这个分支既保留了读失败，又无条件补了一条 missing。
boundary：真正缺失仍只报 missing；字段级非法仍走字段错误；NULL 只报读失败。

## 复现

1. 取一个 v9 案件，`printf 'null' > assessment/DECISION.json`；
2. `bsim check <case> --gate brief`；
3. 期望：只有 “must contain a JSON object”（或等价的 unreadable 行），没有 “is missing”。

## 本该红的检查

`tests/lib/gates/brief.e2e.mjs` 覆盖了截断 brief 的 G18、缺字段、字段非法，但没有
“文件存在、顶层非对象”的 gate 用例；W3 只在 readiness 层加了该用例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199..205

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `the brief gate does not call an unreadable brief missing`
- boundary: 缺失仍只报 missing；字段非法仍走字段级错误；截断 JSON 仍是 G18/读失败；
  `checkBrief` 的 legacy 分支不变。

## 红绿证据

- 先红: `a16bf3cd`的 `node --test --test-name-pattern="the brief gate does not call an unreadable brief missing" tests/lib/gates/brief.e2e.mjs`：
  `an existing brief is not called missing`——gate 同时输出 “must contain a JSON object” 与
  “assessment/DECISION.json is missing”。
- 后绿: 同一用例 PASS；brief suite 31/31；`pnpm verify` 21 gates PASS；`pnpm test` 全 lane 仅两条
  release-record（重切后绿）。
- 变异: `pnpm backlog:prove-red BUG-206-brief-gate-calls-unreadable-missing` 在下面的反向补丁上 RED
  （`not ok 1 - the brief gate does not call an unreadable brief missing`），HEAD 上 GREEN。
- 反向补丁（恢复无条件 missing 行）：

```diff
diff --git a/packages/bizsim-pack/src/lib/gates/brief.mjs b/packages/bizsim-pack/src/lib/gates/brief.mjs
index ba528824..2211388c 100644
--- a/packages/bizsim-pack/src/lib/gates/brief.mjs
+++ b/packages/bizsim-pack/src/lib/gates/brief.mjs
@@ -52,6 +52,2 @@ export function checkBrief(runDir) {
   if (!status.brief) {
-    // A read failure is its own diagnosis; only an absent brief is "missing".
-    if (status.errors.length > 0) {
-      return { ok: false, errors: [...new Set(errors)], readiness: status.readiness };
-    }
     return { ok: false, errors: [...new Set([...errors, 'assessment/DECISION.json is missing'])], readiness: status.readiness };
```

## 修复关联

- owner: `packages/bizsim-pack/src/lib/gates/brief.mjs`（`checkBrief`：`status.errors` 非空时不补
  missing 行）
- readiness: `packages/bizsim-pack/src/lib/brief-readiness.mjs`（`briefStatus` 的 unreadable 通道）
- 契约: `openspec/specs/run-gates/spec.md` “A current-schema case requires the decision brief”
  （MODIFIED：不可读 ≠ 缺失；场景 “An unreadable brief is not missing”）
- 回归: `tests/lib/gates/brief.e2e.mjs`
- change: `brief-gate-unreadable`
