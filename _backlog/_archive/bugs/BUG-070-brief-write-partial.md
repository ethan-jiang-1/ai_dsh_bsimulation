---
status: 已修
opened: 2026-11-14
severity: P2
fix: 2026-11-14-brief-write-integrity
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: backlog:prove-red BUG-070 RED then GREEN; carried BUG-071 RED/GREEN; pnpm test 1206, verify:fast PASS.
---

# BUG-070: bsim brief --write 失败时 ASSESSMENT 已改、FINAL/JSON 未改

## 症状

`bsim brief --write` 在 FINAL 不可写时退出 2，但 ASSESSMENT 已经被改写，FINAL 与
DECISION.json 没跟上：

```text
brief --write -> exit 2
stderr: EACCES: permission denied, open '.../deliverables/FINAL.md'
assessment changed: true
```

下一次 gate 看到的 ASSESSMENT/FINAL/JSON 三者不一致。

## 根因

`packages/bizsim-pack/src/lib/brief-render.mjs` 的 `writeBrief`：

- 先验证 brief、构造 `writes`；
- 然后按 `[ASSESSMENT.md, FINAL.md]` 顺序直接 `fs.writeFileSync`；
- 最后才写 DECISION.json 的 `brief_digest`。

任何一个文件写入失败，前面已写入的文档不会回滚；没有 preflight 可写性，
也没有 staging/atomic 多文件提交。

## 复现

```sh
# 复制一个 v9/v11 run，accept-pack；改 DECISION.json 的 confidence_reason；
# chmod 444 deliverables/FINAL.md；运行 bsim brief <run> --write
# => exit 2；assessment/ASSESSMENT.md 已变化
```


## 本该红的检查

brief 测试覆盖“无 marker/非法 brief 拒绝前不写”，没有“第二个文件系统写失败”
的多文件原子性负例；`writeBrief` 注释的 “refuses before writing anything” 只被
当作文档承诺。

## 修好判据

- 永久回归: tests/cli/commands.spec.mjs :: a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged
- 预检每个 target 的父目录/文件可写（或先写到临时区），全部成功后再替换；
  失败时回滚任何已替换文件，并保持 JSON digest 不落。
- 正常 --write 仍更新两文档 + digest。

## 红绿证据

- 先红: `node --test --test-name-pattern="a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged" tests/cli/commands.spec.mjs` -> not ok（修复前实跑）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-070-brief-write-partial`（反向补丁见下）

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
- oracle：`writeBrief` 注释 “refuses before writing anything”；brief gate 要求
  ASSESSMENT/FINAL/JSC 三者 digest 一致。
- 落地: `packages/bizsim-pack/src/lib/brief-render.mjs`, `tests/cli/commands.spec.mjs`
- 补记（2026-11-14，coverage）：为覆盖回滚分支，`writeBrief` 增加 `deps.rename` 测试 seam；本卡反向补丁已按新 HEAD 重生成，`prove-red` 重跑 RED/GREEN。
