---
status: 已修
opened: 2026-11-24
severity: P2
fix: cli-read-and-flag
review: agent
reviewed: 2026-11-24
reviewer: subagent:1cb414ba-7de4-47fa-9b89-074f9e40fa4d
review_note: backlog:prove-red BUG-271 RED then GREEN; reviewer 1cb414ba raised the tail boundary and the unreadable-read gap; fixed in-range (positive-integer rule, named read wrapper) and the subset runs 56/56
---

# BUG-271: index-raw-eisdir-on-directory

## 症状

`bsim index` 遇到 `<workspace>/runs/INDEX.md` 是目录时，直接冒泡原始 fs 错误，而不是既有的"拒绝覆盖不是本命令生成的文件"具名拒绝：

```text
I2 index over symlinked INDEX:   exit=2 bsim: G18: symlink …/runs/INDEX.md …
I3 index when INDEX is dir:      exit=2 bsim: EISDIR: illegal operation on a directory, read
```

对照 `packages/bizsim-pack/scripts/bsim/commands/runs.mjs` 的 `index` 命令：它在写之前有

```js
if (runSetFiles.exists('INDEX.md')) {
  const current = runSetFiles.read('INDEX.md');
  if (!current.startsWith('# Cases (derived)\n')) {
    throw new Error(`refusing to overwrite … : not a generated case index; move it or choose another workspace`);
  }
}
```

这段守卫本意是"不是我们生成的就不覆盖"，但对目录（以及不可读文件）先抛 `EISDIR`，守卫自己的消息永远到不了。同类错误处理在 `BUG-240`（`publish` 先读收据再判 containment）与 `BUG-269`（投影消费方裸 `EISDIR`）已经出现过，属于同一族的"原始 fs 错误穿透具名拒绝"。严重度低：命令仍然失败（非 0），只是诊断信息变成内核 errno。

## 根因

- **trigger**：`<workspace>/runs/INDEX.md` 是目录、`EACCES` 不可读、或 `ENOTDIR` 组件。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/runs.mjs` 的 `index.run` 用 `caseFiles(runsRoot).read('INDEX.md')` 读取既有索引以判断来源，读取本身抛错时没有 `try/catch` 归类，`EISDIR`/`EACCES` 直接冒到 CLI 顶层；只有 symlink 被 `writeAtomic` 的 `rejectSymlinks` 预先拦成 `G18`（因为那是写路径，不是读路径）。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/runs.mjs`（`index.run`）。
- **boundary**：生成器自己的索引（以 `# Cases (derived)\n` 开头）继续被原地覆盖；symlink 的 `G18` 不变；不存在 `INDEX.md` 时正常写出；`--workspace` 解析与 `listRuns` 行为不变。
- **falsifier**：读取既有索引改用 `readTextResult`（或显式 `lstat` + `isFile`），对目录/不可读给出 `refusing to overwrite …: INDEX.md is not a regular file` 的具名错误；`I3` 的输出从 `EISDIR` 变成该消息，退出码仍非 0。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const CLI = 'packages/bizsim-pack/scripts/bsim/cli.mjs';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'idx-'));
const bp = path.join(tmp, 'bp.md'); fs.writeFileSync(bp, '# BP\n');
const env = { ...process.env, DSH_HOME: path.join(tmp, 'home'), BSIM_HOME: '', BSIM_WORKSPACE: '' };
const run = (a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env });
const ws = path.join(tmp, 'ws'); fs.mkdirSync(ws);
run(['init', '--workspace', ws, '--slug', 'c', '--bp', bp, '--type', 'quick_review', '--language', 'zh']);
fs.mkdirSync(path.join(ws, 'runs/INDEX.md'));
const r = run(['index', '--workspace', ws]);
console.log('exit=', r.status, '|', (r.stdout || r.stderr).trim().split('\n')[0]);
EOF
```

实际观察：`exit= 2 | bsim: EISDIR: illegal operation on a directory, read`。

## 本该红的检查

`tests/cli/runs.e2e.mjs` 覆盖了"拒绝覆盖非生成索引"（文本不匹配）与 symlink，但没有把 `INDEX.md` 做成目录/不可读文件；`tests/lib/gates/adversarial-matrix.spec.mjs` 的 EISDIR 向量没有覆盖 `bsim index`。

## 修复编组

- 编组: solo
- 不并组: `BUG-258`/`BUG-269`: 同族但对象是工件存在性与投影消费方；本卡只涉及 `bsim index` 的一条读取

## 修好判据

- 永久回归: `tests/cli/runs.e2e.mjs` :: `index refuses a directory or unreadable INDEX.md with a named error`
- boundary: `tests/cli/runs.e2e.mjs`、`tests/cli/surface.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="index refuses a directory or unreadable INDEX.md with a named error" tests/cli/runs.e2e.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-271-index-raw-eisdir-on-directory`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/runs.mjs a/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
index a4779376..048c4a62 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/runs.mjs
@@ -179,19 +179,8 @@ export const index = {
       '',
     ];
     const runSetFiles = caseFiles(runsRoot);
-    // A directory or an unreadable INDEX.md is a named refusal, not a raw EISDIR.
-    const indexKind = runSetFiles.kind('INDEX.md');
-    if (indexKind !== 'missing' && indexKind !== 'file') {
-      const label = indexKind === 'dir' ? 'a directory' : indexKind;
-      throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: INDEX.md is ${label}, not a file`);
-    }
-    if (indexKind === 'file') {
-      let current;
-      try {
-        current = runSetFiles.read('INDEX.md');
-      } catch (error) {
-        throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: INDEX.md is unreadable (${error.message})`);
-      }
+    if (runSetFiles.exists('INDEX.md')) {
+      const current = runSetFiles.read('INDEX.md');
       if (!current.startsWith('# Cases (derived)\n')) {
         throw new Error(`refusing to overwrite ${path.join(runsRoot, 'INDEX.md')}: not a generated case index; move it or choose another workspace`);
       }
```

## 修复关联

- `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`（`index.run`）
- `packages/bizsim-pack/src/lib/read.mjs`（`readTextResult` 分类）
- `tests/cli/runs.e2e.mjs`
- fix change: 待开（建议 `cli-read-classification`）
