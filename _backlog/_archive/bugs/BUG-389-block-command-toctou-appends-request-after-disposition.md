---
status: 已修
opened: 2026-12-03
severity: P2
fix: cli-writer-lock-and-toctou
review: agent
reviewed: 2026-12-02
reviewer: subagent:c8e2e3c7-d366-4003-a0cb-de4362178ad2
review_note: independent review PASS; backlog:prove-red BUG-389-block-command-toctou-appends-request-after-disposition RED then GREEN
---

# BUG-389: bsim block checks terminal status outside lock, appending dangling BLOCK REQUEST after block_disposition block

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

真实多进程自然并发（零故障注入）下，同时运行 `bsim block <run> --reason ...` 与 `bsim decide <run> --type block_disposition --option block`：
- 两个命令均返回 **`exit 0`**。
- `human/FEEDBACK.md` 中 `block_disposition block` 先落盘，`BLOCK REQUEST` 后落盘。
- 结果：在已为 `status: "blocked"` 的案件上，`pendingBlockRequest(runDir)` 永久非空，`bsim status` 持续报 `bsim: block requested: ...; a human must record block_disposition block|resume|supersede`（同样窗口也适用于与 `supersede` / `closed` 并发）。

预期行为出处：`openspec/specs/run/protocol/spec.md` §A block is a human-routed control state；`packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`（closed / blocked / superseded 不得追加 `BLOCK REQUEST`）。

## 根因

- **trigger**：`bsim block <run> --reason ...` 与 `bsim decide <run> --type block_disposition --option block`（或 `supersede` / 关案）并发执行。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/ledger.mjs::block.run` 在锁外执行 `readState` 并校验终态（`closed`/`blocked`/`superseded`），随后才分别调用 `appendFeedback` 与锁外 `appendJournal`。若 `block_disposition block` 在检查后先提交，`block` 仍继续向 `human/FEEDBACK.md` 追加 `BLOCK REQUEST`，留下永久挂起的孤儿请求。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/ledger.mjs::block`。
- **boundary**：在非终态运行上顺序执行 `bsim block` 仍正常写入 `BLOCK REQUEST` 与 journal；已 `blocked`/`superseded`/`closed` 上仍拒绝。
- **falsifier**：反向补丁撤回 `block.run` 中的 `withLock(runDir, ...)`，并发 `block` 与 `block_disposition block` 回归立即在 `status === 'blocked'` 上留下非空 `pendingBlockRequest` 变红。

## 复现

```sh
node --test --test-name-pattern="concurrent block and block_disposition never leave a dangling BLOCK REQUEST on a blocked run" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **space**：`BUG-355` 回归仅覆盖顺序执行 `block` → `block_disposition`，未测两者并发交错。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-384-research-commands-bypass-writer-lock
- 同组: BUG-384-research-commands-bypass-writer-lock, BUG-386-advance-unlocked-writecurrent-corrupts-compass, BUG-388-accept-pack-concurrent-toctou-double-commit, BUG-389-block-command-toctou-appends-request-after-disposition
- 不并组: BUG-358/359/360/387 (case move lock & archive refusal)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: concurrent block and block_disposition never leave a dangling BLOCK REQUEST on a blocked run
- 边界保持绿：顺序 `bsim block` 与 `bsim decide --type block_disposition` 回归保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="concurrent block and block_disposition never leave a dangling BLOCK REQUEST on a blocked run" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: block must reject once concurrent block_disposition committed blocked (actual: 0)`)
- 后绿: 同一命令 -> pass (1/1)
- 变异: `pnpm backlog:prove-red BUG-389-block-command-toctou-appends-request-after-disposition`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/ledger.mjs
@@ -1,6 +1,6 @@
 import { optionalText, requireDir, requireText, statusOf, validateFlags } from '../args.mjs';
 import { appendDecision, appendFeedback, appendJournal } from '../../../src/lib/ledger.mjs';
-import { readState, withLock } from '../../../src/lib/state.mjs';
+import { readState } from '../../../src/lib/state.mjs';
 import { attachSession, findWorkspaceSessions, traceEvents, traceFacts, traceRun, writeTrace } from '../../../src/lib/trace.mjs';
 
 export const decide = {
@@ -57,14 +57,12 @@ export const block = {
     validateFlags(flags, block.flags);
     const runDir = requireDir(positional[1]);
     const reason = requireText(flags, 'reason');
-    withLock(runDir, () => {
-      const state = readState(runDir);
-      if (state.phase === 'closed') throw new Error('cannot request a block on a closed run');
-      if (state.status === 'blocked') throw new Error('run is already blocked');
-      if (state.status === 'superseded') throw new Error('run is superseded');
-      appendFeedback(runDir, { source: 'system', text: `BLOCK REQUEST: ${reason}`, disposition: 'pending', route: 'human_decision' });
-      appendJournal(runDir, 'lead', `Block requested: ${reason}`);
-    });
+    const state = readState(runDir);
+    if (state.phase === 'closed') throw new Error('cannot request a block on a closed run');
+    if (state.status === 'blocked') throw new Error('run is already blocked');
+    if (state.status === 'superseded') throw new Error('run is superseded');
+    appendFeedback(runDir, { source: 'system', text: `BLOCK REQUEST: ${reason}`, disposition: 'pending', route: 'human_decision' });
+    appendJournal(runDir, 'lead', `Block requested: ${reason}`);
     process.stdout.write('block requested; a human must record block_disposition block|resume|supersede\n');
     return 0;
   },
```

## 修复关联

- 修复 change：`cli-writer-lock-and-toctou`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/ledger.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：将 `block` 命令的终态检查与 `appendFeedback`/`appendJournal` 合并到同一个 `withLock(runDir, ...)`，消除与 `block_disposition` 并发时遗留孤儿 `BLOCK REQUEST` 的窗口。
- 相关历史卡：`_backlog/_archive/bugs/BUG-355-block-disposition-never-clears-feedback-request.md`
