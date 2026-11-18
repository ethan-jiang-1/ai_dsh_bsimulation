---
status: 已修
opened: 2026-11-19
severity: P1
fix: cli-route-boundaries
review: agent
reviewed: 2026-11-19
reviewer: subagent:8808f4fa-e251-40b6-a3ed-f4a846229ea4
review_note: backlog:prove-red BUG-174-final-symlink-outside-case RED then GREEN (its own named regression, one-file reverse patch)
---

# BUG-174: /bizsim/final follows a symlink outside the case and answers POST/HEAD

## 症状

把 `<run>/deliverables/FINAL.md` 换成指向 `/tmp/secret.txt` 的 symlink，调用
注册的 `/bizsim/final?run=<run>` handler：
GET、POST、HEAD 都返回 200，body 是 `TOP-SECRET-OUTSIDE-THE-CASE`。只读 route
读了一个 case 外的任意可读文件，且不接受的非 GET 方法也返回 200。

## 根因

[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) 的
`finalRoute` 用 `path.join(run,'deliverables/FINAL.md')` + `existsSync` +
`readFileSync`，没有 lstat/containment 检查，也没有 method gate。owner：
`packages/bizsim-pack/src/cockpit/routes.mjs`。boundary：真正 case 内 FINAL 的
GET 200 不变；缺失/坏 run 的 404 不变；symlink/outside 要 400/404 带 code；
非 GET 要 405。证伪：symlink FINAL 被拒绝，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §7：
init run；`ln -s /tmp/secret.txt $RUN/deliverables/FINAL.md`；GET/POST/HEAD
`/bizsim/final?run=$RUN` → 200 + secret body。

## 本该红的检查

cockpit 的 “read only known files” 与 host route containment。
[cockpit.e2e.mjs](../../tests/lib/cockpit/cockpit.e2e.mjs) 只测真实 FINAL 的
GET（没有 method 字段），没有 symlink 或 POST/HEAD。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit.e2e.mjs` :: `final refuses a symlink outside the case and non-GET methods`
  同时保持真实 FINAL、缺失 FINAL、坏 run 的 404/400。

## 红绿证据

- 先红: `node --test --test-name-pattern="final refuses a symlink outside the case and non-GET methods" tests/lib/cockpit/cockpit.e2e.mjs` -> 见卡内先红行
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-174-final-symlink-outside-case`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/routes.mjs a/packages/bizsim-pack/src/cockpit/routes.mjs
index 4b65ae6..ba9e9cc 100644
--- b/packages/bizsim-pack/src/cockpit/routes.mjs
+++ a/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -93,9 +93,4 @@ function projectionRoute(req, res) {
 
 function finalRoute(req, res) {
-  const method = String(req?.method ?? 'GET').toUpperCase();
-  if (method !== 'GET') {
-    send(res, 405, { error: 'FINAL is a read-only route; use GET', code: 'method-not-allowed' });
-    return;
-  }
   const onRunSet = runSetRefusal(req);
   if (onRunSet) {
@@ -117,16 +112,4 @@ function finalRoute(req, res) {
     return;
   }
-  // A symlinked FINAL can name any file on the host; the case's FINAL is a real
-  // file inside the case, never a link out of it.
-  let stat = null;
-  try {
-    stat = fs.lstatSync(file);
-  } catch {
-    stat = null;
-  }
-  if (!stat || !stat.isFile()) {
-    send(res, 400, { error: 'FINAL.md is not a readable regular file inside the case; a symlink, directory, or special file is refused', code: 'symlink-final' });
-    return;
-  }
   let final = '';
   try {
```

## 修复关联

fixed by `cli-route-boundaries`；owner `packages/bizsim-pack/src/cockpit/routes.mjs`，回归在 `tests/lib/cockpit/cockpit.e2e.mjs`。本卡补丁只回退该文件的边界检查。
