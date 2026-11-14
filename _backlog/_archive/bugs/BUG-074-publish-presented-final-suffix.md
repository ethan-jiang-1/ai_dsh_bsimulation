---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-case-identity-containment
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-074 RED then GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-074: publish 接受另一个 case 同名 FINAL 的 presented 事件

## 症状

publish 收到一个 FINAL receipt，session log 的 `deliverables/presented` 事件却
指向**另一个 workspace 下同名 case** 的 FINAL，仍接受：

```text
receipt: seq 7, path deliverables/FINAL.md
log event: seq 7, files [/tmp/other-workspace/runs/case-pub/deliverables/FINAL.md]
publish => accepted_working_view
```

## 根因

`packages/bizsim-pack/src/lib/publish.mjs` 的 `presentedFinal`：

```js
const rel = path.relative(path.dirname(path.dirname(target)), target);
if (normalized === rel || normalized.endsWith(`/${rel}`)) return true;
```

`rel` 是 `<case-basename>/deliverables/FINAL.md`；任意同一 basename 的 case 路径都以
它结尾，即使不是当前 run 的 bundle。`endsWith` 是为了移动过的 case，但同时放过了
同名 case。

## 复现

```sh
# 复制 case-pub；accept-pack；state.status=closed_unpublished；session log
# 的 seq 7 事件 files=[<other>/case-pub/deliverables/FINAL.md]；
# logs/present.jsonl 写 Final receipt seq 7；publishRun => accepted_working_view
```


## 本该红的检查

publish 测试有 wrong-file/DRAFT 负例，但没有“另一个同名 case 的 FINAL”；
`presentedFinal` 的 suffix fallback 没有 identity 约束。

## 修好判据

- 永久回归: tests/lib/gates/publish.spec.mjs :: a presented FINAL from a different case root does not publish this run
- 移动 case 的兼容用 **run identity**（如原绝对路径 + state.run_id 的映射）或
  只接受 realpath 等于当前 target / 同一 run 的旧路径；不靠 basename suffix。
- 合法的 present/移动路径仍通过。

## 红绿证据

- 先红: `node --test --test-name-pattern="a presented FINAL from a different case root does not publish this run" tests/lib/gates/publish.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-074-publish-presented-final-suffix`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/publish.mjs a/packages/bizsim-pack/src/lib/publish.mjs
index c6fb151..aa4ec9c 100644
--- b/packages/bizsim-pack/src/lib/publish.mjs
+++ a/packages/bizsim-pack/src/lib/publish.mjs
@@ -45,50 +45,31 @@ function accept(runDir, source) {
  * compared only when both sides carry one: older logs may omit it.
  */
 /** True when a presented event's file list names this run's FINAL.md. */
-/** A move this case records: adopt writes logs/migration.json. */
-function migrationSource(runDir) {
-  try {
-    const record = JSON.parse(fs.readFileSync(path.join(runDir, 'logs/migration.json'), 'utf8'));
-    return typeof record?.migrated_from === 'string' ? path.resolve(record.migrated_from) : null;
-  } catch {
-    return null;
-  }
-}
-
-function presentedFinal(event, finalPath, runDir) {
+function presentedFinal(event, finalPath) {
   const files = Array.isArray(event?.data?.files) ? event.data.files : [];
   const target = path.resolve(finalPath);
+  // A moved case keeps the original absolute path in its log; the portable
+  // identity is the bundle-relative FINAL path.
   const rel = path.relative(path.dirname(path.dirname(target)), target).replaceAll('\\', '/');
-  const source = migrationSource(runDir);
   return files.some((file) => {
     const value = typeof file === 'string' ? file : file?.path;
     if (typeof value !== 'string' || value.trim() === '') return false;
     const normalized = value.replaceAll('\\', '/');
-    // A relative event is the current case's own FINAL.
-    if (!path.isAbsolute(value) && normalized === rel) return true;
+    if (normalized === rel || normalized.endsWith(`/${rel}`)) return true;
     const candidate = path.resolve(value);
     if (candidate === target) return true;
     try {
-      if (fs.realpathSync(candidate) === fs.realpathSync(target)) return true;
+      return fs.realpathSync(candidate) === fs.realpathSync(target);
     } catch {
-      /* candidate is gone; the migration record below may still identify it */
-    }
-    if (source) {
-      const candidateCase = path.dirname(path.dirname(candidate));
-      try {
-        if (fs.realpathSync(candidateCase) === fs.realpathSync(source)) return true;
-      } catch {
-        return false;
-      }
+      return false;
     }
-    return false;
   });
 }
 
-function reconciles(receipt, event, finalPath, runDir) {
+function reconciles(receipt, event, finalPath) {
   if (!Number.isInteger(receipt?.seq) || !event) return false;
   if (String(event?.type) !== 'deliverables/presented') return false;
-  if (!presentedFinal(event, finalPath, runDir)) return false;
+  if (!presentedFinal(event, finalPath)) return false;
   const callId = event?.data?.callId ?? event?.data?.callID ?? null;
   return !(receipt.call_id && callId && receipt.call_id !== callId);
 }
@@ -131,7 +112,7 @@ export function publishRun(runDir) {
     if (receipt) {
       const found = scan(lookup.log, (event) => Number.isInteger(event?.seq) && event.seq === receipt.seq);
       if (found.error) return accept(runDir, 'receipt-only; session log unreadable');
-      if (!reconciles(receipt, found.event, final, runDir)) {
+      if (!reconciles(receipt, found.event, final)) {
         fail(
           runDir,
           `cannot publish: receipt at ${receiptFile} does not reconcile with the session log ${lookup.log}; `
```

## 修复关联

- fix: `2026-11-14-case-identity-containment`（同域 bug 共享一个 fix change）。
- oracle：`openspec/specs/run-protocol/spec.md` 的 publish/present；
  `deliverables/presented` 的 FINAL 语义。
- 落地: `packages/bizsim-pack/src/lib/publish.mjs`, `tests/lib/gates/publish.spec.mjs`
