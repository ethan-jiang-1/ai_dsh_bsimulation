---
status: 已修
opened: 2026-11-14
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-067: trace gate 对 blocked/superseded run 不检查 goal

## 症状

一个 `status: blocked`、phase `simulated`、Lead goal 仍 `active` 的 run，trace gate
返回 **ok: true**：

```json
{"gate":"trace","name":"trace","ok":true,"errors":[],"note":"child sessions: 2"}
```

spec 要求 blocked/superseded run 的 goal 必须是 `complete` 或 `blocked`；active goal
应失败。

## 根因

`packages/bizsim-pack/src/lib/gates/trace.mjs` 的 `checkRunGoal`：

```js
const closed = state.phase === 'closed';
const blocked = state.phase === 'blocked' || state.phase === 'superseded';
if (!closed && !blocked) return;
```

`blocked`/`superseded` 是 **status**，不是 phase；blocked run 的 phase 仍是
`simulated`/`reviewed`，因此 goal 检查被整体跳过。

## 复现

```sh
node runtime/tmp/explore/round25-trace-blocked.mjs
# state {phase:'simulated', status:'blocked', session_id:'session-blocked-0001'}
# {"ok": true, "errors": [], "note":"child sessions: 2"}
```

脚本用真 session log（goal phase `active`）+ analyst/critic child，调用
`runGate(runDir,'trace')`。

## 本该红的检查

`tests/lib/evidence/trace.spec.mjs` 覆盖 closed 无 goal/active goal，但没有
`status: blocked`（phase 不是 closed）的用例；`checkRunGoal` 的 blocked 分支是死代码。

## 修好判据

- 永久回归: `tests/lib/evidence/trace.spec.mjs` ::
  `a blocked run with an active goal fails the trace gate`，以及 superseded 变体。
- `checkRunGoal` 用 `state.status` 判断 blocked/superseded（closed 仍看 phase），
  allowed phase 按 spec：closed → complete；blocked/superseded → complete|blocked。
- 不改变正常 closed/published 的 goal 要求。

## 修复关联

- 期望 `fix: direct`（trace gate 的状态/相位判断）。
- oracle：`openspec/specs/run-gates/spec.md:354-380`。
- 证据（2026-11-14，direct）: `tests/lib/evidence/trace.spec.mjs` :: a blocked run with an active goal fails the trace gate 先红后绿；`pnpm test` 全lane通过。
