---
status: 已修
opened: 2026-11-19
severity: P1
fix: run-protocol-integrity-2
review: agent
reviewed: 2026-11-19
reviewer: subagent:b04026e0-9b6b-410f-8467-8c685c9cab10
review_note: backlog:prove-red BUG-165 RED then GREEN (not ok 1 - a parked advance refuses a run that moved while it waited); independent review PASS WITH FINDINGS (stale CURRENT on refusal, publish unguarded, delta wording/duplicate, gate-level rerun assertion) — all fixed; deltas keep every existing scenario; verify:fast PASS
---

# BUG-165: a parked advance commits a stale phase after the lock holder moves the run

## 症状

run 在 `framed`。进程 A 运行 `bsim advance --to basis`：它读到 `framed`、校验
transition、跑 basis gates，然后在 `mutateState` 的 `.bsim.lock` 上等待。持有
锁的进程 B 在此期间把 run 推进到 `basis` 再 `simulated` 并释放锁。A 拿到锁后
仍把 `phase` 写成 `basis`——一个 B 已经离开的相位；A 的 gate 结果是基于旧
相位的，`state.revision` 增加了，但相位**回退**了。期望：A 拒绝并写 0 行
（exit 2，提示 run moved），run 保持 `simulated`。

## 根因

[lifecycle.mjs](../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs)
的 `advance` 用进入函数时读到的 `state` 做 `isTransitionAllowed` 与 gates，
之后 [state.mjs](../../packages/bizsim-pack/src/lib/state.mjs) 的
`mutateState` 在锁内**重新读** state，却无条件执行 `draft.phase = target`；
`mutateState` 只保证串行化，不保证“读到的前提仍然成立”。owner：
`scripts/bsim/commands/lifecycle.mjs`（advance）+ `src/lib/state.mjs`
（`mutateState` 没有 expectation 钩子）。boundary：没有并发 writer 的
advance 不变；同相位修复不变；被移动的 run 必须拒绝且不写 state/CURRENT。

## 复现

一个进程用 `withLock` 持有 `.bsim.lock`：先 busy-wait 400ms，再
`mutateState(basis)`、50ms 后 `mutateState(simulated)`，再持有 500ms 后释放；
150ms 时 spawn `bsim advance <run> --to basis`。无修复：advance 最终 exit 0，
`phase=basis`；有修复：exit 2 且 `phase=simulated`。

## 本该红的检查

执行/并发面：现有 advance 测试都是单进程、无锁竞争；没有测试在“读到前提”与
“写入”之间插入另一个 writer，所以这条 TOCTOU 从未被测到。

## 修复编组

- 编组: cluster
- 共同契约: a run-moving operation is decided against the state it will write to — a stale expectation refuses and writes nothing, and a rerun/selection starts a fresh identity instead of reusing the old one.
- 同组: BUG-166-rerun-stale-comparison-round, BUG-167-second-selection-replaces-set
- 不并组: BUG-164/175/176/182/183 是 document grammar（另一 change）。

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `a parked advance refuses a run that moved while it waited`

## 红绿证据

- 先红: `node --test --test-name-pattern="a parked advance refuses a run that moved while it waited" tests/lib/run/state.e2e.mjs` -> 见下方先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-165-advance-toctou-lock-stale`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/state.mjs a/packages/bizsim-pack/src/lib/state.mjs
index b864781..dd0e30b 100644
--- b/packages/bizsim-pack/src/lib/state.mjs
+++ a/packages/bizsim-pack/src/lib/state.mjs
@@ -372,14 +372,9 @@ export function withLock(runDir, fn) {
   }
 }
 
-export function mutateState(runDir, mutate, options = {}) {
+export function mutateState(runDir, mutate) {
   return withLock(runDir, () => {
     const state = readState(runDir);
-    // A writer that decided on an earlier snapshot can refuse instead of
-    // overwriting a fact another writer committed while it was parked.
-    if (typeof options.expect === 'function' && !options.expect(state)) {
-      throw new Error(options.staleMessage ?? `run state changed since it was read (revision ${state.revision}); reread and retry`);
-    }
     const next = { ...state };
     mutate(next);
     next.updated_at = nowIso();
diff --git b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
index d6562b0..b373c0d 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -178,33 +178,15 @@ export const advance = {
       appendCheckLog(runDir, `advance:${target}`, false, routeProblem);
       throw new Error(routeProblem);
     }
-    let next;
-    try {
-      next = mutateState(runDir, (draft) => {
-      draft.phase = target;
-      draft.status = target === 'closed' ? 'closed_unpublished' : target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent';
-      if (target === 'simulated') draft.basis_digest = basisDigest(runDir);
-    }, {
-      // The transition and gates were decided on the snapshot read above; if the
-      // run moved while this advance waited for the lock, applying the target
-      // would overwrite the newer commit (even backwards).
-      expect: (fresh) => fresh.phase === state.phase && fresh.revision === state.revision,
-      staleMessage: `run moved while the advance was parked: expected ${state.phase}@${state.revision}, found a newer state; rerun bsim advance --to ${target}`,
-      });
-    } catch (error) {
-      // The pre-gate write normalized CURRENT from the snapshot; a refused
-      // advance must leave the derived view matching the state that won.
-      try {
-        writeCurrent(runDir, readState(runDir));
-      } catch {
-        /* the state is unreadable; the original error is the useful one */
-      }
-      throw error;
-    }
     // Freeze the execution projection while the log is still reachable. A closed
     // run outlives its DSH home; without this the only account of what happened
     // leaves with the home. Best-effort: it must never fail the transition.
     if (target === 'closed') freezeTraceSummary(runDir);
+    const next = mutateState(runDir, (draft) => {
+      draft.phase = target;
+      draft.status = target === 'closed' ? 'closed_unpublished' : target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent';
+      if (target === 'simulated') draft.basis_digest = basisDigest(runDir);
+    });
     appendCheckLog(runDir, `advance:${target}`, true, gates.length ? `gates ${gates.join('+')} PASS` : 'no gate');
     process.stdout.write(`${JSON.stringify(statusOf(next), null, 2)}\n`);
     return 0;
diff --git b/packages/bizsim-pack/src/lib/publish.mjs a/packages/bizsim-pack/src/lib/publish.mjs
index 9c7b91f..bfb46f2 100644
--- b/packages/bizsim-pack/src/lib/publish.mjs
+++ a/packages/bizsim-pack/src/lib/publish.mjs
@@ -33,15 +33,10 @@ function isPresentedFinal(event, finalPath, runDir) {
     && files.some((file) => typeof file?.path === 'string' && resolve(file.path) === target);
 }
 
-function accept(runDir, source, expected = null) {
+function accept(runDir, source) {
   const next = mutateState(runDir, (draft) => {
     draft.status = 'accepted_working_view';
-  }, expected ? {
-    // The evidence scan ran against `expected`; a run that moved since must not
-    // be accepted on that stale read.
-    expect: (fresh) => fresh.phase === expected.phase && fresh.status === expected.status && fresh.revision === expected.revision,
-    staleMessage: 'run moved while publish was verifying the presentation; reread and retry',
-  } : {});
+  });
   appendCheckLog(runDir, 'publish', true, `FINAL presented: deliverables/FINAL.md (${source})`);
   return next;
 }
@@ -153,7 +148,7 @@ export function publishRun(runDir) {
   if (lookup.log) {
     if (receipt) {
       const found = scan(lookup.log, (event) => Number.isInteger(event?.seq) && event.seq === receipt.seq);
-      if (found.error) return accept(runDir, 'receipt-only; session log unreadable', state);
+      if (found.error) return accept(runDir, 'receipt-only; session log unreadable');
       if (!reconciles(receipt, found.event, final, runDir)) {
         const prefix = eventNamesOutsidePath(found.event, runDir) ? `${RULE.CONTAINMENT}: ` : '';
         fail(
@@ -162,7 +157,7 @@ export function publishRun(runDir) {
             + 'the receipt seq must name a deliverables/presented event for this session, and a shared call id must match',
         );
       }
-      return accept(runDir, 'session log', state);
+      return accept(runDir, 'session log');
     }
     const found = scan(lookup.log, (event) => isPresentedFinal(event, final, runDir));
     if (found.error) {
@@ -179,7 +174,7 @@ export function publishRun(runDir) {
         `${prefix}cannot publish: no matching receipt at ${receiptFile} and no deliverables/presented record for deliverables/FINAL.md in ${state.session_id}; call present on FINAL, then publish`,
       );
     }
-    return accept(runDir, 'session log', state);
+    return accept(runDir, 'session log');
   }
 
   // No readable log: the receipt is the evidence that travelled with the case.
@@ -187,7 +182,7 @@ export function publishRun(runDir) {
     const generation = lookup.unsupported?.length
       ? `; unsupported session generation ${lookup.unsupported.join(', ')}`
       : '';
-    return accept(runDir, `receipt-only${generation}`, state);
+    return accept(runDir, `receipt-only${generation}`);
   }
 
   if (!lookup.home) {
```

## 修复关联

fixed by `run-protocol-integrity-2`；owner `packages/bizsim-pack/src/lib/state.mjs` + `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` + `packages/bizsim-pack/src/lib/publish.mjs`，回归在 `tests/lib/run/state.e2e.mjs`。`mutateState` 的 expectation 钩子 + `advance` 的 phase/revision 期望 + 拒绝时从新 state 重写 CURRENT；`publish` 传同一 guard（同规则，无独立回归）。
