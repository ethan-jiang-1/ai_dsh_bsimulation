---
status: 已修
opened: 2026-11-22
severity: P2
fix: case-read-containment-residuals
review: agent
reviewed: 2026-11-22
reviewer: subagent:a755c31b-f6ce-4f63-99cd-90ac6a1b4ebd
review_note: backlog:prove-red BUG-204-manual-drift-folds-containment RED then GREEN; cluster carried by BUG-199-pack-evidence-follows-symlink. REVIEW PASS (subagent a755c31b).
---

# BUG-204: manual drift reports an escaping symlink as missing

## 症状

`manualDrift` 检查 run 的 manual 副本与 pack 是否一致。如果 `AGENTS.md`（或
`reference/PHASES.md`）是指向案件外的 symlink，它被报成 `missing`，
`describeManualDrift` 打印 “missing AGENTS.md”；`bsim status`/lifecycle 的输出因此把
“读不了/越界”说成“没写”。契约（run-gates “Every case document read is contained”）
要求 G18 且不跟随；这条读也没有走 `caseFiles` 的错误通道（它用了 reader，但把
GrammarError 吞掉了）。

## 根因

`packages/bizsim-pack/src/lib/manual.mjs` 的 `runText` 用
`try { files.exists/read } catch { return null }`，把 ENOENT 与 G18 折成同一个
`null`，随后 `manualDrift` 把它归入 `missing`。boundary：真正缺失仍是 missing；
stale 判定不变；案件内 symlink 可读。

## 复现

1. 取一个 run，`ln -s /tmp/outside.md AGENTS.md`；
2. `manualDrift(run).missing` 含 `AGENTS.md`；
3. 期望：G18/unreadable，而不是 missing。

## 本该红的检查

`tests/lib/run/run.spec.mjs` 只用普通文件；没有 escaping symlink 的 manual 用例。

## 修复编组

- 编组: cluster
- 共同契约: a case document read goes through the one containment reader; an escaping symlink fails G18 and is never followed; a missing file stays missing.
- 同组: BUG-199（primary）、BUG-200、BUG-201
- 不并组: BUG-202/203

## 修好判据

- 永久回归: `tests/lib/run/run.spec.mjs` :: `an escaping manual symlink is unreadable, not missing`
- boundary: 真缺失仍是 missing；stale 判定不变；案件内 symlink 可读；`raw case read` 规则覆盖
  `lib/manual.mjs`（若该文件仍有裸读则一并迁移）。

## 红绿证据

- 先红: `3052c664` 的 `node --test --test-name-pattern="an escaping manual symlink is unreadable, not missing" tests/lib/run/run.spec.mjs`：`drift.unreadable` 为空、`AGENTS.md` 落在 `missing`（TypeError: drift.unreadable` undefined 之前先断言失败）
- 后绿: 同一用例 PASS；affected 七个 suite 95/95；`pnpm test` 全 lane 仅两条 release-record
  用例外绿（重切 `c3699d82` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-204-manual-drift-folds-containment` 在下面的反向补丁上 RED，
  HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/lib/manual.mjs b/packages/bizsim-pack/src/lib/manual.mjs
index 90892b69..6ae35878 100644
--- a/packages/bizsim-pack/src/lib/manual.mjs
+++ b/packages/bizsim-pack/src/lib/manual.mjs
@@ -39,3 +39,3 @@ export function manualDrift(runDir) {
     } catch (error) {
-      if (error instanceof GrammarError) return { unreadable: target };
+      if (error instanceof GrammarError) return null;
       return null;
```

## 修复关联

- 读 owner: `packages/bizsim-pack/src/lib/manual.mjs`（`runText` / `manualDrift` / `describeManualDrift`）
- 唯一 reader: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`）
- 机械 guard: `tests/lib/run/run.spec.mjs`（`manual.mjs` 仍读 pack scaffold，规则覆盖留给按 owner 的目录规则）
- 回归: `tests/lib/run/run.spec.mjs`
- change: `case-read-containment-residuals`（carried，primary BUG-199）
