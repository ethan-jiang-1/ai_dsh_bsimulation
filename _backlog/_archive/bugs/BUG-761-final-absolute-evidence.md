---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-761-final-absolute-evidence RED then GREEN (own case, own reverse patch)
---

# BUG-761: final re-anchors an absolute evidence path under the case, so an external name can pass

## 症状

在案件内放一个 decoy `<case>/etc/hosts.md`，把 `FINAL.md` 的 Evidence map 单元格写成 `/etc/hosts.md`：

~~~text
F9-final-abs-evidence -> PASS final (exit 0)
F9-advance-closed     -> exit 0, phase closed
~~~

对照：一个真实存在的**案件内**绝对路径（`/Users/…/basis/BASIS.md`）却 `FAIL final - … names evidence … which does not exist in the case`，尽管文件存在。契约：`openspec/specs/artifacts/decision-brief/spec.md`「every named evidence file SHALL exist inside the case」。

## 根因

`packages/bizsim-pack/src/lib/gates/final.ts` 的存在性检查用 `files.exists(path.join(runDir, file))`。`path.join` 不会在绝对片段处重置，于是 `/etc/hosts.md` 被重新锚定为 `<case>/etc/hosts.md`，decoy 命中；而真实绝对路径被拼成 `<case>/Users/...` 而误报不存在。边界：相对路径的既有存在性检查、缺失/转义 symlink 的拒绝不变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F9-final-abs-evidence exit=0 PASS
# 对照：标准相对路径仍 PASS；不存在的相对路径仍 FAIL
~~~

## 本该红的检查

gate-space：final 的「证据路径是否 case-relative」面；BUG-744/745 只覆盖读失败与目录替换。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-753（scope fail-closed）、BUG-750（PEV 归因）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `final refuses an absolute evidence path even when a same-named file exists in the case`
- 边界: 合法相对证据路径仍 PASS；缺失相对路径仍 FAIL。

## 红绿证据

- 先红: 证据格写 `/etc/hosts.md` 并在案内放同名诱饵，`--gate final` 仍 PASS；`pnpm backlog:prove-red BUG-761-final-absolute-evidence` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/lib/gates/artifact-gates.spec.ts :: final refuses an absolute evidence path even when a same-named file exists in the case`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-761-final-absolute-evidence` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 385db648..7ca48bd5 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -132,9 +123,2 @@ function referenceErrors(runDir: string, cells: readonly string[], columns: read
   for (const file of extractEvidenceFiles(evidenceCell)) {
-    // `path.join(runDir, '/etc/hosts.md')` re-anchors the absolute fragment under
-    // the case, so a same-named decoy passed while a real absolute path was
-    // reported missing. The record is case-relative (BUG-761).
-    if (path.isAbsolute(file)) {
-      errors.push(`FINAL source map ${claim} names evidence ${file}, which is not case-relative`)
-      continue
-    }
     if (!files.exists(path.join(runDir, file))) {
```

## 修复关联

`packages/bizsim-pack/src/lib/gates/final.ts`（evidence 存在性）、`packages/bizsim-pack/src/lib/paths.ts`、`tests/lib/gates/gate-strength.spec.ts`。
