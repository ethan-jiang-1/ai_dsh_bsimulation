---
status: 调查中
opened: 2026-12-05
severity: P0
fix: none
family: none
---

# BUG-529: assertContainedPath G18 containment bypassed by POSIX backslash symlinks and external symlinks

## 症状

`assertContainedPath`（`G17`/`G18` 唯一路径包含守卫）存在两处绕过：
1. 在 POSIX（macOS/Linux）下，案件目录内若存在文件名含反斜杠的符号链接（如 `a\b.md -> /outside/secret.txt`），`caseFiles(runDir).read('a\\b.md')` 与 `readTextResult` 直接读取并泄露案外文件内容，不触发 `G18`。
2. 当传入指向案件内部的外部符号链接绝对路径（如 `/tmp/ext-link.md -> <case>/RUN.md`）并启用 `{ rejectSymlinks: true }` 时，`writeAtomic` 不会拒绝对该外部路径写/替换文件，反而在案件根目录之外覆写了 `/tmp/ext-link.md`。

## 根因

1. `uncollapsedRelative`（`packages/bizsim-pack/src/lib/paths.mjs`）无条件执行 `raw.replaceAll('\\', path.sep)`，在 POSIX 上将字面文件名中的 `\` 拆成虚假目录段，使 `walkContainedSegments` 检查不存在的 `a/b.md` 而放行真实存在的 `a\b.md` 逃逸软链。
2. 当 `targetPath` 为落在 `resolvedRoot`/`canonicalRoot` 之外的绝对路径时，`uncollapsedRelative` 返回 `null`，导致 `walkContainedSegments` 完全被跳过，`rejectSymlinks: true` 失效且 `assertContainedPath` 返回案外 `target`。

- Boundary：案件内部的合法相对/绝对子路径与内部软链（在 `rejectSymlinks: false` 时）仍须正常工作；Windows 风格分隔符在明确相对子路径中的处理不得放行真实 POSIX 逃逸软链。
- Falsification：若上述两类路径均抛出 `GrammarError`（`G17`/`G18`）且 `writeAtomic` 不写案外文件，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { caseFiles, readTextResult } from "./packages/bizsim-pack/src/lib/read.mjs";
import { writeAtomic } from "./packages/bizsim-pack/src/lib/write.mjs";
const root = "/tmp/bug529-repro"; fs.rmSync(root, { recursive: true, force: true });
const runDir = path.join(root, "case");
const outsideSecret = path.join(root, "secret.txt");
const outsideTarget = path.join(root, "ext-link.md");
fs.mkdirSync(runDir, { recursive: true });
fs.writeFileSync(outsideSecret, "TOP_SECRET_OUTSIDE_DATA\n");
fs.writeFileSync(path.join(runDir, "RUN.md"), "# RUN\n");
fs.symlinkSync(outsideSecret, path.join(runDir, "a\\b.md"));
console.log("Part A:", JSON.stringify(caseFiles(runDir).read("a\\b.md")));
fs.symlinkSync(path.join(runDir, "RUN.md"), outsideTarget);
writeAtomic(runDir, outsideTarget, "OVERWRITTEN\n", { rejectSymlinks: true });
console.log("Part B:", fs.lstatSync(outsideTarget).isSymbolicLink(), JSON.stringify(fs.readFileSync(outsideTarget, "utf8")));
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`Part A: "TOP_SECRET_OUTSIDE_DATA\n"`，`Part B: false "OVERWRITTEN\n"`。

## 本该红的检查

`tests/` 对 `assertContainedPath` 仅测试了普通 `/` 子路径与直接指向案外的软链，未测试 POSIX 文件名含 `\` 的逃逸软链及指向案内的外部绝对路径软链。

## 修复编组

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
