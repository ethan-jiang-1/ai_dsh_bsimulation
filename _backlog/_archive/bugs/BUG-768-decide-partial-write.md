---
status: 已修
opened: 2026-12-14
severity: P1
fix: decide-ledger-commit
family: lifecycle-transaction
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer4
review_note: backlog:prove-red BUG-768-decide-partial-write RED then GREEN on the refused-state-write case. The blocker was readQuestion: it returns (H0 pending) unless the ledger holds a frame_run confirm, so a compass rendered before the row landed described the pre-commit world and the structure gate rejected it. Both readers now take the decision the commit carries.
---

# BUG-768: bsim decide appends the decision before the state/compass commit, so a failed decide is still honored

## 症状

把 `frame/GOAL.md` 换成同名目录后：

~~~text
bsim decide <case> --type frame_run --option confirm
bsim: frame/GOAL.md: is a directory, not a regular file   (exit 2)
grep '^| DEC' <case>/decisions/DECISIONS.md               # 已追加 confirmed 行
# 恢复 GOAL.md 后：
bsim advance <case> --to framed   -> exit 0, phase framed
~~~

即命令告诉操作者失败，但 append-only 账本已经记录了这次决定，后续 `advance` 把它当作已确认；`rerun` 还会把 `frame_run` 行带进新迭代，无法原地撤销。另一条（`CURRENT.md` 换成目录）留下 `state.active_decision`/revision 已提交、命令仍 exit 2 的一半写。契约：`run/protocol` 的 decision ledger 是 H0/H1/H2 的事实来源；失败的写入不得被后续读取当作已发生。

## 根因

`packages/bizsim-pack/src/lib/ledger.ts` 的 `appendDecision` 先 `appendContained('decisions/DECISIONS.md', row)`，再 `mutateState`（`src/lib/state.ts` 的 `deriveCompass` 在 commit 后读 GOAL/COMPASS）；compass 派生失败时账本行已落盘，而 state 提交与否取决于失败点，两者不是一次事务。边界：正常 decide 的 row+state+compass 必须保持一致；`--owner`/phase 拒绝的既有错误不变。

## 复现

~~~sh
C=<ws>/runs/case-demo; cp -R <fresh-case> $C
rm -f $C/frame/GOAL.md && mkdir $C/frame/GOAL.md
node packages/bizsim-pack/scripts/bsim/cli.mjs decide $C --type frame_run --option confirm; echo exit=$?
grep '^| DEC' $C/decisions/DECISIONS.md
rmdir $C/frame/GOAL.md && cp <fresh-case>/frame/GOAL.md $C/frame/GOAL.md
node packages/bizsim-pack/scripts/bsim/cli.mjs advance $C --to framed; echo exit=$?
~~~

## 本该红的检查

gate-space：decision 的「账本与 state 原子提交」面；现有测试用正常文件形状，没有在 commit 后失败点注入故障。

## 修复编组

- 编组: cluster
- 共同契约: 一次生命周期变更对目标校验前置条件，把 state/ledger/audit 作为一次事务提交，且每个结局恰好一条审计行。（family: `lifecycle-transaction`）
- 同组: BUG-765-advance-closed-route, BUG-773-session-bypasses-pack-gate, BUG-774-publish-refusal-no-audit, BUG-779-research-plan-terminal-write, BUG-780-advance-audit-atomicity（主卡）
- 不并组: BUG-759（pack 少传 state）、BUG-754（state.json 可写）——那是消费者与写入权威
- 落地顺序: 3/3

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `a decide whose CURRENT.md is a directory leaves no decision row`
- 边界: 正常 decide 的成功路径、以及已记录决定的读取不变。

## 红绿证据

- 先红: `frame/GOAL.md` 换成目录后 decide 报失败，但 `DECISIONS.md` 已多出 DEC-002 行（实测；`pnpm backlog:prove-red BUG-768-decide-partial-write` 在一次性 worktree 里应用下列反向补丁后复现）
- 后绿: `tests/cli/commands.spec.ts :: a decide whose compass derivation fails leaves no decision row and no state change` 通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-768-decide-partial-write` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.ts a/packages/bizsim-pack/src/lib/ledger.ts
index d258d7d2..7b840b16 100644
--- b/packages/bizsim-pack/src/lib/ledger.ts
+++ a/packages/bizsim-pack/src/lib/ledger.ts
@@ -20,4 +20,5 @@ import { assertAgentPack } from './gates/agent-pack.ts'
 import { portableCaseText } from './paths.ts'
-import { PHASES, mutateStateWithAudit, nowIso, readState, withLock, type RunState } from './state.ts'
+import { PHASES, mutateState, nowIso, readState, withLock, type RunState } from './state.ts'
 import { appendContained, writeAtomic } from './write.ts'
+import { deriveCompass } from './navigation.ts'
 import { caseFiles, describeReadFailure, readJsonObject } from './read.ts'
@@ -374,7 +375,9 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
     const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`
-    // Row, state, and compass are one commit. The derivation reads the ledger (the
-    // H0 confirmation and the review route), so the row being committed is passed
-    // through or the compass describes the world before it (BUG-768).
-    const pending = { type, option }
-    mutateStateWithAudit(runDir, (next) => {
+    // The compass is derived inside the state commit, which runs after this row is
+    // written; if the compass cannot be derived the command fails with the row
+    // already on disk and the next advance honors a decision that failed
+    // (BUG-768). Prove derivability first, then write.
+    deriveCompass(runDir, state)
+    appendContained(runDir, 'decisions/DECISIONS.md', row)
+    mutateState(runDir, (next) => {
       next.active_decision = id
@@ -401,3 +404,3 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
       }
-    }, { append: { file: 'decisions/DECISIONS.md', text: row }, pending })
+    })
     return id
diff --git b/packages/bizsim-pack/src/lib/navigation.ts a/packages/bizsim-pack/src/lib/navigation.ts
index 13dce8e9..506fe650 100644
--- b/packages/bizsim-pack/src/lib/navigation.ts
+++ a/packages/bizsim-pack/src/lib/navigation.ts
@@ -208,7 +208,3 @@ function reviewedGate(state: RunState, facts: CompassFacts = {}): CompassGateTar
 /** Derived case compass; never authority; never a second writer. */
-export function deriveCompass(
-  runDir: string,
-  state: RunState | null = null,
-  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
-): string {
+export function deriveCompass(runDir: string, state: RunState | null = null): string {
   const current = state ?? readState(runDir)
@@ -239,3 +235,3 @@ export function deriveCompass(
     '',
-    readQuestionSafe(runDir, pending) ?? '(H0 pending)',
+    readQuestionSafe(runDir) ?? '(H0 pending)',
     '',
diff --git b/packages/bizsim-pack/src/lib/run-question.ts a/packages/bizsim-pack/src/lib/run-question.ts
index 3d303e98..1ce6ed09 100644
--- b/packages/bizsim-pack/src/lib/run-question.ts
+++ a/packages/bizsim-pack/src/lib/run-question.ts
@@ -6,15 +6,4 @@ import { errorCodeOf } from './value.ts'
 
-/**
- * The exact H0 question from RUN.md, or the pending marker.
- *
- * @param runDir - the case directory
- * @param pending - the decision a caller is about to commit. The confirmation is
- *   read from the ledger, so a writer that appends `frame_run confirm` in the same
- *   transaction must pass it here or the compass renders `(H0 pending)` for a run
- *   that is about to be confirmed (BUG-768).
- */
-export function readQuestion(
-  runDir: string,
-  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
-): string {
+/** The exact H0 question from RUN.md, or the pending marker. */
+export function readQuestion(runDir: string): string {
   const file = path.join(runDir, 'RUN.md')
@@ -22,5 +11,3 @@ export function readQuestion(
   if (!files.exists(file)) return '(H0 pending)'
-  const confirmation = pending?.type === 'frame_run'
-    ? { option: pending.option ?? '' }
-    : latestDecision(runDir, 'frame_run', ['intake'])
+  const confirmation = latestDecision(runDir, 'frame_run', ['intake'])
   if (confirmation?.option !== 'confirm') return '(H0 pending)'
@@ -34,8 +21,5 @@ export function readQuestion(
 /** The decision question, or null when the run cannot answer (unreadable state). */
-export function readQuestionSafe(
-  runDir: string,
-  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
-): string | null {
+export function readQuestionSafe(runDir: string): string | null {
   try {
-    return readQuestion(runDir, pending)
+    return readQuestion(runDir)
   } catch (error) {
diff --git b/packages/bizsim-pack/src/lib/state.ts a/packages/bizsim-pack/src/lib/state.ts
index 6fc278da..a019058f 100644
--- b/packages/bizsim-pack/src/lib/state.ts
+++ a/packages/bizsim-pack/src/lib/state.ts
@@ -634,4 +634,2 @@ export function mutateStateWithAudit(
     readonly append?: { readonly file: string; readonly text: string } | undefined
-    /** The decision this append commits, so the compass renders the post-commit world. */
-    readonly pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | undefined
   } = {},
@@ -648,3 +646,3 @@ export function mutateStateWithAudit(
     }
-    const compass = deriveCompass(runDir, next, options.pending ?? null)
+    const compass = deriveCompass(runDir, next)
     const entries: { file: string; text: string }[] = [
```

## 修复关联

`packages/bizsim-pack/src/lib/ledger.ts`（`appendDecision`）、`packages/bizsim-pack/src/lib/state.ts`（`mutateState`/`deriveCompass`）、`tests/cli/commands.spec.ts`。
