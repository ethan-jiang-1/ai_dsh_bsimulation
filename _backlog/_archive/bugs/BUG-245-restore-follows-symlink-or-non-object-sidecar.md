---
status: 已修
opened: 2026-11-23
severity: P1
fix: restore-sidecar-containment
review: agent
reviewed: 2026-11-24
reviewer: subagent:f6b94197-6364-4667-aa6a-ac0fd025ab45
review_note: backlog:prove-red BUG-245 RED then GREEN; subagent review PASS
---

# BUG-245: restore-follows-symlink-or-non-object-sidecar

## 症状

`bsim restore` / `restoreCase` 在读取归档伴随文件 `.archive/<name>__<utc>.json`（sidecar）时：
1. **跟踪指向 `.archive` 外部的 symlink**：当 sidecar `.json` 被替换为指向工作区外 JSON 文件的符号链接时，`bsim restore <archived>` 不报任何错误，直接按外部文件内容（例如 `original_basename: "case-stolen"`）把归档恢复到 `runs/case-stolen` 并移除该符号链接。这违反 `openspec/specs/deployment/spec.md#L1100-L1133` 与 `openspec/specs/run-protocol/spec.md#L1591` 对归档恢复操作的符号链接阻断契约。
2. **接受 `null` / 数组 / 标量 JSON 作为有效或缺失 sidecar**：当 sidecar 为 `null`、`[]` 或 `"bad"` 时，`restoreCase` 不报 `invalid archive sidecar`（对比 `tests/lib/case/case-archive.spec.mjs#L39` 仅在 `{bad json` 时报错），而是把 `null` 当作“无 sidecar（ENOENT）”或让 `[]` / `"bad"` 通过校验回落默认命名。

实测输出：
- 把 `.archive/<archived>.json` 替换为指向外部 `outside.json`（含 `original_basename: "case-stolen"`）的符号链接后执行 `bsim restore <archived> --json` -> exit 0，恢复至 `.../runs/case-stolen`。
- 把 `.archive/<archived>.json` 写入 `null\n`、`[]\n` 或 `"bad"\n` 后调用 `restoreCase` -> 均正常恢复成功，未抛出 `/invalid archive sidecar/`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: `.archive/<archived>.json` 为符号链接，或其 JSON 内容为 `null`、数组或标量值，随后执行 `bsim restore <archived>`。
- **mechanism**: `packages/bizsim-pack/src/lib/case-archive.mjs` 中的 `restoreCase` 直接把 sidecar 路径传给 `packages/bizsim-pack/src/lib/case-ops.mjs` 的 `readOptionalJson(file, 'archive sidecar')`；而 `readOptionalJson` 直接调用裸 `fs.readFileSync(file, 'utf8')`（未用 `lstatSync` 检查 `isSymbolicLink()`，也未限制 `isFile()`），且对 `JSON.parse` 结果既不检验是否为非数组对象、又把合法解析出的 `null` 与 `ENOENT` 一样返回 `null`。
- **owner**: `packages/bizsim-pack/src/lib/case-ops.mjs`（`readOptionalJson`）与 `packages/bizsim-pack/src/lib/case-archive.mjs`（`restoreCase`）。
- **boundary**: sidecar 真正不存在（`ENOENT`，见 `case-archive.spec.mjs#L58-L65`）或为正常 JSON 对象且不含 `..` / 路径分隔符时，`restoreCase` 必须保持原有默认命名、`--to` 与回滚行为完全不变；`.archive/_audit.jsonl` 审计写入不受影响。
- **falsifier**: `readOptionalJson` 先 `lstatSync` 拒绝 symlink 及非普通文件，并在 `JSON.parse` 后断言 `!parsed || typeof parsed !== 'object' || Array.isArray(parsed)`（`restoreCase` 报错 `invalid archive sidecar`）；再跑同一复现，symlink 与 `null`/`[]`/`"bad"` sidecar 均在任何目录移动之前失败拒绝。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug245-'));
try {
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');
  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const arch = JSON.parse(execFileSync(process.execPath, ['packages/bizsim-pack/scripts/bsim/cli.mjs', 'archive', runDir, '--yes', '--json'], { encoding: 'utf8' }));
  const outside = path.join(tmp, 'outside.json');
  fs.writeFileSync(outside, JSON.stringify({ schema: 1, original_basename: 'case-stolen', archived_from: runDir }));
  fs.rmSync(`${arch.to}.json`, { force: true });
  fs.symlinkSync(outside, `${arch.to}.json`);
  console.log(JSON.parse(execFileSync(process.execPath, ['packages/bizsim-pack/scripts/bsim/cli.mjs', 'restore', arch.to, '--json'], { encoding: 'utf8' })));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：CLI exit `0` 并输出 `"to": ".../runs/case-stolen"`。

## 本该红的检查

- **入口 / 混沌矩阵面**：`tests/lib/case/case-archive.spec.mjs` 仅用 `{bad json` 测过 bad sidecar，且对 symlink 只测试了归档目录本身，未将 sidecar `.json` 的 symlink 与非对象 JSON（`null`/`[]`/scalar）纳入回归矩阵。

## 修复编组

- 编组: solo
- 不并组: BUG-234: different file/contract (`_run-settings.json`); BUG-236: different module (`calc`/`research`/`case-export`)

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a symlinked or non-object archive sidecar`
- boundary: 正常 archive/restore/purge 与缺少 sidecar（`ENOENT`）回退 `--to` 的测试全部保持绿色。

## 红绿证据

- 先红: `node --test --test-name-pattern="restore refuses a symlinked or non-object archive sidecar" tests/lib/case/case-archive.spec.mjs` -> fail (`Missing expected exception: a symlinked sidecar must be refused before restoring`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-245-restore-follows-symlink-or-non-object-sidecar`

```diff
diff --git b/packages/bizsim-pack/src/lib/case-ops.mjs a/packages/bizsim-pack/src/lib/case-ops.mjs
index e698d5e7..1630f3f3 100644
--- b/packages/bizsim-pack/src/lib/case-ops.mjs
+++ a/packages/bizsim-pack/src/lib/case-ops.mjs
@@ -11,7 +11,6 @@ import {
   insidePath,
 } from './paths.mjs';
 import { nowIso } from './state.mjs';
-import { parseJsonObject } from './read.mjs';
 import { isDirectoryPath } from './workspace.mjs';
 
 const OS_SYMLINK_ROOTS = new Set([
@@ -129,22 +128,14 @@ export function ensurePrivateDir(dir, mode = 0o700) {
   return dir;
 }
 
-/** Read a JSON object sidecar/metadata file if present; returns null on ENOENT. */
+/** Read a JSON sidecar/metadata file if present; returns null on ENOENT. */
 export function readOptionalJson(file, label = 'metadata') {
-  const stat = lstatOrNull(file);
-  if (!stat) return null;
-  if (stat.isSymbolicLink()) throw new Error(`invalid ${label}: refusing symlinked file ${file}`);
-  if (!stat.isFile()) throw new Error(`invalid ${label}: not a regular file`);
-  let raw;
   try {
-    raw = fs.readFileSync(file, 'utf8');
+    return JSON.parse(fs.readFileSync(file, 'utf8'));
   } catch (error) {
-    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return null;
+    if (error.code === 'ENOENT') return null;
     throw new Error(`invalid ${label}: ${error.message}`);
   }
-  const parsed = parseJsonObject(raw, label);
-  if (!parsed.ok) throw new Error(`invalid ${label}: ${parsed.error.message}`);
-  return parsed.value;
 }
 
 /** Write a file inside a staging or archive control directory. */
```

## 修复关联

- 修复变更：`restore-sidecar-containment`
- `packages/bizsim-pack/src/lib/case-ops.mjs` (`readOptionalJson`)
- `packages/bizsim-pack/src/lib/case-archive.mjs` (`restoreCase`)
- `tests/lib/case/case-archive.spec.mjs`
