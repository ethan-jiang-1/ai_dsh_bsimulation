---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-brief-write-integrity
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-071 RED then GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-071: bsim brief --write 跟随 case 内 symlink 写到 bundle 外

## 症状

case 内 `assessment/ASSESSMENT.md` 是指向 bundle 外的 symlink 时，
`bsim brief --write` 跟随它写到 bundle 外：

```text
outside changed true
symlink still true
writeBrief => ok:true
```

`case-export`/adopt/migrate 都拒绝 symlink，唯独 brief 写路径跟随。

## 根因

`packages/bizsim-pack/src/lib/brief-render.mjs` 的 `writeBrief`：

```js
const text = fs.readFileSync(file,'utf8');
...
fs.writeFileSync(file, text, 'utf8');
```

`readFileSync`/`writeFileSync` 跟随 symlink；没有 `lstat`/realpath 检查，也没有
复用 case 复制路径的 symlink 拒绝。

## 复现

```sh
# 复制一个 v9/v11 run；把 assessment/ASSESSMENT.md 换成 symlink 到 bundle 外；
# 改 DECISION.json 使 render 变化；bsim brief <run> --write
# => ok:true；bundle 外文件被改写
```


## 本该红的检查

brief 测试只用普通文件；`case-export` 的 symlink 拒绝没有复用到 brief；
`writeBrief` 没有 lstat 负例。

## 修好判据

- 永久回归: tests/cli/commands.spec.mjs :: brief --write refuses a symlinked target
- 写入前 lstat ASSESSMENT/FINAL/DECISION.json；symlink（以及父目录 symlink）拒绝，
  不写任何文件；错误信息点明路径。
- 真实文件路径的正常写入不变。

## 红绿证据

- 先红: `node --test --test-name-pattern="brief --write refuses a symlinked target" tests/cli/commands.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-071-brief-write-symlink`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/brief-render.mjs a/packages/bizsim-pack/src/lib/brief-render.mjs
index 8a8108e..024a2d5 100644
--- b/packages/bizsim-pack/src/lib/brief-render.mjs
+++ a/packages/bizsim-pack/src/lib/brief-render.mjs
@@ -160,26 +160,7 @@ function replaceRegion(documentText, block) {
  * Render the brief into ASSESSMENT (required) and FINAL (when it exists).
  * Returns the digest and the files written; refuses before writing anything.
  */
-/** A writable regular file inside the case, with no symlinked component. */
-function targetProblem(runDir, file) {
-  const rel = path.relative(runDir, file);
-  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) return `${file} is outside the case`;
-  let cursor = runDir;
-  for (const part of rel.split(path.sep)) {
-    cursor = path.join(cursor, part);
-    if (!fs.existsSync(cursor)) return `${rel} is missing`;
-    if (fs.lstatSync(cursor).isSymbolicLink()) return `${rel} is a symlink; refusing to write through it`;
-  }
-  try {
-    fs.accessSync(file, fs.constants.W_OK);
-  } catch {
-    return `${rel} is not writable`;
-  }
-  return null;
-}
-
-export function writeBrief(runDir, deps = {}) {
-  const rename = deps.rename ?? fs.renameSync;
+export function writeBrief(runDir) {
   const { brief } = readBrief(runDir);
   if (!brief) return { ok: false, errors: ['assessment/DECISION.json is missing'] };
   const state = readState(runDir);
@@ -201,39 +182,21 @@ export function writeBrief(runDir, deps = {}) {
   }
   const targets = [assessmentPath(runDir)];
   if (fs.existsSync(finalPath(runDir))) targets.push(finalPath(runDir));
-  const decisionFile = briefPath(runDir);
-  const problems = [...targets, decisionFile].map((file) => targetProblem(runDir, file)).filter(Boolean);
-  if (problems.length > 0) return { ok: false, errors: problems };
   const writes = [];
   for (const file of targets) {
+    if (!fs.existsSync(file)) return { ok: false, errors: [`${path.relative(runDir, file)} is missing; write the document before rendering the brief`] };
     const text = fs.readFileSync(file, 'utf8');
     const replaced = replaceRegion(text, block);
     if (replaced === null) return { ok: false, errors: [`${path.relative(runDir, file)} has no marked ${REGION_START} region`] };
     writes.push([file, replaced]);
   }
-  const next = { ...brief, provenance: { ...(brief.provenance ?? {}), brief_digest: digest } };
-  const plans = [
-    ...writes.map(([file, text]) => ({ file, text, original: fs.readFileSync(file, 'utf8'), tmp: '' })),
-    { file: decisionFile, text: `${JSON.stringify(next, null, 2)}\n`, original: fs.readFileSync(decisionFile, 'utf8'), tmp: '' },
-  ];
-  const temps = [];
-  const renamed = [];
-  try {
-    for (const plan of plans) {
-      plan.tmp = `${plan.file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
-      fs.writeFileSync(plan.tmp, plan.text, { encoding: 'utf8', mode: 0o600 });
-      temps.push(plan.tmp);
-    }
-    for (const plan of plans) {
-      rename(plan.tmp, plan.file);
-      renamed.push(plan);
-    }
-  } catch (error) {
-    for (const plan of renamed) {
-      try { fs.writeFileSync(plan.file, plan.original, 'utf8'); } catch { /* best effort */ }
-    }
-    for (const tmp of temps) fs.rmSync(tmp, { force: true });
-    return { ok: false, errors: [error.message] };
-  }
+  for (const [file, text] of writes) fs.writeFileSync(file, text, 'utf8');
+  writeBriefDigest(runDir, brief, digest);
   return { ok: true, digest, files: targets.map((file) => path.relative(runDir, file)) };
 }
+
+/** Store the derived digest in the authored JSON so the file names its render. */
+function writeBriefDigest(runDir, brief, digest) {
+  const next = { ...brief, provenance: { ...(brief.provenance ?? {}), brief_digest: digest } };
+  fs.writeFileSync(briefPath(runDir), `${JSON.stringify(next, null, 2)}\n`, 'utf8');
+}
```

## 修复关联

- fix: `2026-11-14-brief-write-integrity`（同域 bug 共享一个 fix change）。
- oracle：run bundle 自包含；`case-export` 的 “refusing to export a symlink” 先例。
- 落地: `packages/bizsim-pack/src/lib/brief-render.mjs`, `tests/cli/commands.spec.mjs`
- 补记（2026-11-14，coverage）：为覆盖回滚分支，`writeBrief` 增加 `deps.rename` 测试 seam；本卡反向补丁已按新 HEAD 重生成，`prove-red` 重跑 RED/GREEN。
