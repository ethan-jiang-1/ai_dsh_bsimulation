---
status: 已落修
opened: 2026-12-14
severity: P1
fix: lifecycle-transaction-integrity
family: lifecycle-transaction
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

- 永久回归: `tests/cli/commands.spec.ts` :: `a decide whose compass derivation fails leaves no decision row and no state change`
- 边界: 正常 decide 的成功路径、以及已记录决定的读取不变。

## 红绿证据

- 先红: `frame/GOAL.md` 换成目录后 decide 报失败，但 `DECISIONS.md` 已多出 DEC-002 行（实测；`pnpm backlog:prove-red BUG-768-decide-partial-write` 在一次性 worktree 里应用下列反向补丁后复现）
- 后绿: `tests/cli/commands.spec.ts :: a decide whose compass derivation fails leaves no decision row and no state change` 通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-768-decide-partial-write` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.ts a/packages/bizsim-pack/src/lib/ledger.ts
index 7b840b16..a6d0776e 100644
--- b/packages/bizsim-pack/src/lib/ledger.ts
+++ a/packages/bizsim-pack/src/lib/ledger.ts
@@ -22,3 +22,2 @@ import { PHASES, mutateState, nowIso, readState, withLock, type RunState } from
 import { appendContained, writeAtomic } from './write.ts'
-import { deriveCompass } from './navigation.ts'
 import { caseFiles, describeReadFailure, readJsonObject } from './read.ts'
@@ -375,7 +374,2 @@ export function appendDecision(runDir: string, input: AppendDecisionInput): stri
     const row = `| ${id} | ${cell(type)} | ${state.phase} | ${cell(option)} | ${cell(effectiveCandidate)} | ${ownerColumn} | confirmed | ${cell(noteText)} |\n`
-    // The compass is derived inside the state commit, which runs after this row is
-    // written; if the compass cannot be derived the command fails with the row
-    // already on disk and the next advance honors a decision that failed
-    // (BUG-768). Prove derivability first, then write.
-    deriveCompass(runDir, state)
     appendContained(runDir, 'decisions/DECISIONS.md', row)
```

## 修复关联

`packages/bizsim-pack/src/lib/ledger.ts`（`appendDecision`）、`packages/bizsim-pack/src/lib/state.ts`（`mutateState`/`deriveCompass`）、`tests/cli/commands.spec.ts`。
