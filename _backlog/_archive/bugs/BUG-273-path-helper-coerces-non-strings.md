---
status: 已修
opened: 2026-11-24
severity: P2
fix: boundary-input-validation
review: agent
reviewed: 2026-11-24
reviewer: subagent:c26841bc-7f3d-4491-ab00-96f54f405a8d
review_note: backlog:prove-red BUG-273 RED then GREEN; a non-string or NUL target is G17 before any fs call
---

# BUG-273: path-helper-coerces-non-strings

## 症状

`assertContainedPath(root, target)` 对非字符串与含 NUL 的输入做隐式字符串化，返回一个"看起来合法"的相对路径：

```text
C6 null byte:  "a\u0000.md"          <-- 通过 containment
C7 non-string: "42"                  <-- 数字 42 被当成文件名
```

`assertContainedPath` 是整仓唯一路径闸门（`packages/bizsim-pack/src/lib/paths.mjs`，`caseFiles()` 每个方法都经它），其余入口（`paths.mjs` 的 `assertCaseRoot`、`scripts/bsim/args.mjs` 的 `requireDir`）都假定自己拿到的是字符串。任何把它当作"验证器"的下游（`present-receipt.mjs` 的 `caseRelativePath`、`case-ops.mjs` 的 `transferCaseIdentity`）都会把这个值当可信路径继续传递；含 NUL 的路径在下一次 `fs` 调用时才以 `ERR_INVALID_ARG_VALUE` 失败，错误点与来源相隔很远。

严重度低：目前没有可达的 CLI/HTTP 入口会把非字符串送进来（`validateFlags` 与路由都先做了 `typeof` 检查），所以这是**防御纵深**缺口而不是现存利用链。但 `packages/bizsim-pack/src/lib/paths.mjs` 的文档字符串承诺它是"the one containment gate"，一个隐式 `String()` 与其定位不符。

## 根因

- **trigger**：`assertContainedPath`/`assertContainedSegments` 收到 `null`、数字、对象，或含 `\0` 的字符串。
- **mechanism**：`packages/bizsim-pack/src/lib/paths.mjs` 的 `walkContainedSegments`（及 `assertContainedPath` 的入参处理）用模板字符串/`path.resolve` 处理目标，`path.resolve(root, 42)` 会先把 `42` 变成 `"42"`；NUL 字节在 Node 的 `path` 层是合法字符，直到真正 `fs` 调用才被拒绝。函数没有 `typeof target !== 'string'` 与 `target.includes('\0')` 的前置断言。
- **owner**：`packages/bizsim-pack/src/lib/paths.mjs`（`assertContainedPath`）。
- **boundary**：合法的相对/绝对路径、`..` 归一化、`G17`/`G18` 的既有语义与错误文案不变；`canonicalPath` 对相对路径的解析不变；symlink 与 case-root 保护不变。
- **falsifier**：在 `assertContainedPath` 入口断言 `typeof target === 'string' && !target.includes('\0')`（违反报 `G17: target is not a path`），`C6`/`C7` 变成抛错；合法输入全部不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertContainedPath } from './packages/bizsim-pack/src/lib/paths.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pth-'));
const root = path.join(tmp, 'case');
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, 'a.md'), 'x');
for (const value of ['a\0.md', 42]) {
  try { console.log(JSON.stringify(value), '->', JSON.stringify(assertContainedPath(root, value).rel)); }
  catch (e) { console.log(JSON.stringify(value), '-> THREW', e.name); }
}
EOF
```

实际观察：`"a\u0000.md" -> "a\u0000.md"`、`42 -> "42"`。

## 本该红的检查

`tests/lib/run/paths.spec.mjs` 覆盖了 `..`、绝对路径、symlink、`G17`/`G18`，但没有 `null`/数字/NUL 这三类"不是路径"的输入；`tests/lib/run/paths.spec.mjs` 的 `ReadResult` 分类同理。

## 修复编组

- 编组: solo
- 不并组: `BUG-271`: different command 的读取分类；`BUG-272`: CLI flag 值校验

## 修好判据

- 永久回归: `tests/lib/run/paths.spec.mjs` :: `assertContainedPath rejects a non-string and a NUL-bearing target`
- boundary: `tests/lib/run/paths.spec.mjs`、`tests/lib/run/paths.spec.mjs`、`tests/cli/read-path.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="assertContainedPath rejects a non-string and a NUL-bearing target" tests/lib/run/paths.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-273-path-helper-coerces-non-strings`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/paths.mjs a/packages/bizsim-pack/src/lib/paths.mjs
index 40543352..b8d2cb19 100644
--- b/packages/bizsim-pack/src/lib/paths.mjs
+++ a/packages/bizsim-pack/src/lib/paths.mjs
@@ -128,10 +128,6 @@ function walkContainedSegments(canonicalRoot, resolvedRoot, rawRel, targetPath,
  * @returns {{ target: ContainedPath, canonical: ContainedPath, rel: string }}
  */
 export function assertContainedPath(rootDir, targetPath, { rejectSymlinks = false, allowRoot = false, requireDirectory = false } = {}) {
-  // A path is a string with no NUL: coercing a number/object hides a caller bug.
-  if (typeof targetPath !== 'string' || targetPath.includes('\0')) {
-    throw new GrammarError(RULE.CONTAINMENT, 'target is not a path');
-  }
   const resolvedRoot = path.resolve(rootDir);
   const canonicalRoot = canonicalPath(resolvedRoot);
   const raw = String(targetPath ?? '');
```

## 修复关联

- `packages/bizsim-pack/src/lib/paths.mjs`（`assertContainedPath`、`assertContainedSegments`）
- `packages/bizsim-pack/src/lib/present-receipt.mjs`（`caseRelativePath`）
- `tests/lib/run/paths.spec.mjs`
- fix change: 待开（建议 `path-gate-input-types`）
