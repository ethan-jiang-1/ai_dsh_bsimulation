---
status: 已修
opened: 2026-11-19
severity: P2
fix: run-protocol-integrity-2
review: agent
reviewed: 2026-11-19
reviewer: subagent:b04026e0-9b6b-410f-8467-8c685c9cab10
review_note: backlog:prove-red BUG-166-rerun-stale-comparison-round RED then GREEN (its own named regression, minimal patch)
---

# BUG-166: rerun keeps the old comparison round, so the new iteration cannot reach reviewed

## 症状

一个 decision_review 走到 reviewed，H1 确认 set `C1,C2`，执行
`bsim rerun --reason ...`。rerun 后 `phase=basis, iteration=1,
basis_digest=null`，但 `comparison_round` 仍是 1，旧 `candidate_selection` 行仍
是最新 select；旧证据在 `history/iter-0`。重建 iteration-1 的 basis/assessment/
scenarios/panel/PEV-A 并 `advance simulated` 成功后：
`bsim check --gate pev` → “candidates/C1/pev/c has no current-round PEV-C
iteration for comparison round 1”（C2 同）；`advance --to reviewed` → exit 2
`gates failed [pev]`，状态停在 simulated。材料 rerun 的新 iteration 被旧
comparison set 永久卡住。

## 根因

[rerun.mjs](../../packages/bizsim-pack/scripts/bsim/commands/rerun.mjs) 重置
`basis_digest`/`active_candidate`/`active_decision`，但不清
`comparison_round`；[pev.mjs](../../packages/bizsim-pack/src/lib/gates/pev.mjs)
在任一 `comparison_round >= 1` 时启用 set 流程；
[decisions.mjs](../../packages/bizsim-pack/src/lib/decisions.mjs) 的
`comparisonSet` 取最新 select 行，不带 iteration 作用域。owner：
`packages/bizsim-pack/scripts/bsim/commands/rerun.mjs` +
`src/lib/gates/pev.mjs` + `src/lib/decisions.mjs`。boundary：真正的单 iteration
comparison 仍绿；rerun 后应重新开始 comparison；旧的 iter-* 证据归档。
证伪：rerun 后新 iteration 能 advance reviewed，这个观察就不成立。

## 复现

`node runtime/tmp/explore/contract-first-2/run-protocol/probe-rerun-set.mjs`
（跑两次，`out-rerun-set.txt` / `out-rerun-set-run2.txt`）：真 CLI 建
decision_review 到 reviewed，确认 C1,C2，rerun，重建 iteration-1 证据，
`check --gate pev` exit 1，`advance --to reviewed` exit 2。

## 本该红的检查

run-protocol 的 rerun 是 material iteration、PEV current-round、H1 set。
[failure-rerun.e2e.mjs](../../tests/lib/run/failure-rerun.e2e.mjs) 只 rerun
quick_review at simulated（没有 comparison_round）；comparison-set/PEV 测试
从不 rerun。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/run/failure-rerun.e2e.mjs` :: `a material rerun starts a fresh comparison round`
  同时保持 quick_review rerun、历史归档、单 iteration comparison。

## 红绿证据

- 先红: `node --test --test-name-pattern="a material rerun starts a fresh comparison round" tests/lib/run/failure-rerun.e2e.mjs` -> 见下方先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-166-rerun-stale-comparison-round`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs a/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
index 918cd9d..03c2de3 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/rerun.mjs
@@ -6,7 +6,7 @@ import { appendCheckLog, appendJournal } from '../../../src/lib/ledger.mjs';
 import { templateDir } from '../../../src/lib/paths.mjs';
 import { mutateState, readState, withLock } from '../../../src/lib/state.mjs';
 
-const ARCHIVE_DIRS = ['assessment', 'candidates', 'pev', 'panel', 'work', 'scenarios', 'deliverables', 'decisions'];
+const ARCHIVE_DIRS = ['assessment', 'candidates', 'pev', 'panel', 'work', 'scenarios', 'deliverables'];
 
 export const rerun = {
   usage: 'bsim rerun <runDir> --reason <text>',
@@ -46,8 +46,6 @@ export const rerun = {
         draft.basis_digest = null;
         draft.active_candidate = null;
         draft.active_decision = null;
-        // A new iteration starts a new comparison; the old round never carries over.
-        draft.comparison_round = 0;
       });
       appendJournal(runDir, 'lead', `Rerun from iteration ${old}: ${reason}`);
       appendCheckLog(runDir, `rerun:iter-${old}`, true, `reason=${reason}; archived history/iter-${old}`);
```

## 修复关联

fixed by `run-protocol-integrity-2`；owner `packages/bizsim-pack/scripts/bsim/commands/rerun.mjs`，回归在 `tests/lib/run/failure-rerun.e2e.mjs`。`rerun` 把 `decisions/` 归档并清 `comparison_round`；不含 state/ledger。
