---
status: 已修
opened: 2026-11-19
severity: P2
fix: cli-route-boundaries
review: agent
reviewed: 2026-11-19
reviewer: subagent:8808f4fa-e251-40b6-a3ed-f4a846229ea4
review_note: backlog:prove-red BUG-173-purge-deletes-before-audit RED then GREEN (its own named regression, one-file reverse patch)
---

# BUG-173: purge deletes the case before the audit row and leaves the sidecar on failure

## 症状

归档一个 case 后，把 `.archive/_audit.jsonl` 做成目录，运行
`bsim purge <archived> --id <run> --yes --json`。exit 2，raw
`EISDIR ... _audit.jsonl`；archived 目录已经被删除，sidecar `<archived>.json`
还在，`.archive` 里没有 audit row。命令报告失败，但 case 已消失，sidecar
残留。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`purgeCase` 先 `fs.rmSync(source)`，再 `appendAudit`，最后删除 sidecar；
audit 失败时没有回滚/清理，且错误是 raw EISDIR。owner：
`packages/bizsim-pack/src/lib/case-archive.mjs`。boundary：成功 purge 的
audit/sidecar 不变；run id mismatch/`--yes` 缺失仍拒绝；失败不得在删除后报告
“失败”，或至少清理 sidecar。证伪：audit 失败后 archived 目录还在，这个观察
就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §6：
archive；`rm -rf .archive/_audit.jsonl; mkdir .archive/_audit.jsonl`；
`bsim purge $ARCH --id case-x --yes --json` → exit 2，目录消失，sidecar 在。

## 本该红的检查

run-protocol 的 archive/restore/purge 是显式生命周期命令；move 和 audit row
是一个 action；成功 purge 追加 audit。现有
[case-archive.spec.mjs](../../tests/lib/case/case-archive.spec.mjs) 覆盖成功
purge 和 archive/restore audit failure，没有 purge audit failure。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `a failed purge audit leaves the case and names the failure`
  同时保持成功 purge、run-id mismatch、`--yes`、sidecar 清理。

## 红绿证据

- 先红: `node --test --test-name-pattern="a failed purge audit leaves the case and names the failure" tests/lib/case/case-archive.spec.mjs` -> 见卡内先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-173-purge-deletes-before-audit`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/case-archive.mjs a/packages/bizsim-pack/src/lib/case-archive.mjs
index 00ad694..ff074c0 100644
--- b/packages/bizsim-pack/src/lib/case-archive.mjs
+++ a/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -134,17 +134,11 @@ export function purgeCase(archivedDir, { id, yes = false } = {}) {
   if (state.run_id !== id) throw new Error(`run id mismatch: ${state.run_id} != ${id}`);
   const archiveDir = path.dirname(source);
-  // The audit row is the purge's evidence: write it first, so a failed append
-  // leaves the case in place instead of deleting it and then reporting failure.
-  try {
-    appendAudit(archiveDir, {
-      schema: 1,
-      run_id: state.run_id,
-      basename: path.basename(source),
-      purged_at: new Date().toISOString(),
-    });
-  } catch (error) {
-    throw new Error(`purge audit failed; the archived case is unchanged: ${error.message}`);
-  }
   fs.rmSync(source, { recursive: true, force: true });
+  appendAudit(archiveDir, {
+    schema: 1,
+    run_id: state.run_id,
+    basename: path.basename(source),
+    purged_at: new Date().toISOString(),
+  });
   const sidecarFile = sidecarFor(source);
   if (fs.existsSync(sidecarFile)) fs.rmSync(sidecarFile, { force: true });
```

## 修复关联

fixed by `cli-route-boundaries`；owner `packages/bizsim-pack/src/lib/case-archive.mjs`，回归在 `tests/lib/case/case-archive.spec.mjs`。本卡补丁只回退该文件的边界检查。
