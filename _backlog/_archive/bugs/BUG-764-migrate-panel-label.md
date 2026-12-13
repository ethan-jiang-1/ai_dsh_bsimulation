---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-764-migrate-panel-label RED then GREEN (own case, own reverse patch)
---

# BUG-764: migrate-case does not rewrite a panel brief label the panel gate accepts

## 症状

把 `panel/brief.md` 的 run 标签写成 gate 合法但非规范的拼写 `* Run：case-run`（星号 bullet + 全角冒号）：

~~~text
bsim check <src> --gate panel                 -> PASS panel
bsim migrate-case <src> <ws>/runs/case-mig2   -> exit 0
grep Run <ws>/runs/case-mig2/panel/brief.md   -> "* Run：case-run"   （未改写）
bsim check <copy> --gate panel                -> FAIL panel - brief.md: - Run is case-run, not this run (case-mig2)
~~~

即一个迁移前合法的案件，迁移后 `--gate panel` 失败。BUG-746 的修复目标是「按 gate 的 grammar 改写」，但只覆盖规范拼写。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/migrate.ts` 的改写正则 `/^(\s*-\s*run:\s*)/iu` 只接受 `-` bullet 与 ASCII `:`；gate 的 `LABELED_LINE`（`packages/bizsim-pack/src/lib/document.ts`）是 `/^\s*[-*]\s+([^:：]+)[:：]\s*(.*)$/`，接受 `*`、全角冒号、label 内空格。两者不是同一 grammar。边界：规范拼写仍改写；fenced 行仍跳过；其他 brief 字段不变。

## 复现

~~~sh
cp -R <closed-decision_review> <ws>/runs/case-run
sed -i '' 's/- Run: case-run/* Run：case-run/' <ws>/runs/case-run/panel/brief.md
bsim check <ws>/runs/case-run --gate panel            # PASS
bsim migrate-case <ws>/runs/case-run <ws>/runs/case-mig2
bsim check <ws>/runs/case-mig2 --gate panel           # FAIL（期望 PASS）
~~~

## 本该红的检查

gate-space：迁移改写与 gate 读取的 grammar 一致性面；BUG-746 的回归只测 `- Run:`。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-758 也在本组（同一 grammar 权威的另一面）；不并组的是 BUG-756（PEV 轮次范围）、BUG-768（事务）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `migrate-case rewrites every panel-brief run label the panel gate accepts`
- 边界: 规范标签、fenced 示例、以及 gate 的原有 PASS 不变。

## 红绿证据

- 先红: 迁移前 `* Run：case-run` 合法，迁移后 `--gate panel` FAIL；`pnpm backlog:prove-red BUG-764-migrate-panel-label` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/cli/commands.spec.ts :: migrate-case rewrites every panel-brief run label the panel gate accepts`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-764-migrate-panel-label` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
index 8553b025..97119891 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
+++ a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
@@ -105,10 +105,5 @@ export const migrateCase = {
               const { flags } = scanFences(lines)
-              // One grammar with the reader (the panel gate): any bullet, either
-              // colon, and spaces inside the label (BUG-764).
-              const rewritten = lines.map((line, index) => {
-                if (flags[index] === true) return line
-                const match = /^(\s*[-*]\s+)([^:：]+)([:：]\s*)(.*)$/.exec(line)
-                if (!match || (match[2] ?? '').trim().toLowerCase() !== 'run') return line
-                return `${match[1]}${match[2]}${match[3]}${next.run_id}`
-              }).join('\n')
+              const rewritten = lines.map((line, index) => (
+                flags[index] === true ? line : line.replace(/^(\s*-\s*run:\s*).*$/iu, `$1${next.run_id}`)
+              )).join('\n')
               if (rewritten !== briefText) writeAtomic(staging, panelBrief, rewritten)
```

## 修复关联

`packages/bizsim-pack/scripts/bsim/commands/migrate.ts`、`packages/bizsim-pack/src/lib/document.ts`（`labeledLines`）、`tests/cli/commands.spec.ts`。
