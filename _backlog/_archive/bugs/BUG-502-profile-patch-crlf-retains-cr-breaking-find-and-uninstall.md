---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-case-import-calc-cli-and-patch
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 7730f22e: importCase validateState/prefix, calc scale/period checks, CLI --flag values/help, and CRLF profile-patch; 116/116 + verify:fast + backlog:prove-red RED->GREEN x4
---

# BUG-502: bsim profile-patch splitRows retains trailing \r in CRLF cordis.patch.yml causing findBlockRow and uninstall to miss rows

## 症状

当用户的 `cordis.patch.yml` 文件使用 CRLF（`\r\n`）换行时，`findBlockRow(crlfPatch, 'bar')` 返回 `{"found":false,"unsupported":null}`，`bsim uninstall --legacy-rows` 等命令无法识别并清理已有的插件配置行。

## 根因

`splitRows`（`packages/bizsim-pack/scripts/bsim/profile-patch.mjs`）直接按 `'\n'` 切行，未清除行尾 `'\r'`。后续匹配、缩进判定与比较时，`block.lines` 及标量解析残留 `'\r'`，导致 `findBlockRow`、`hasBlockRow` 与 `removeRows` 在 CRLF 文档中静默失配。

- Boundary：LF 格式的 `cordis.patch.yml` 增删查行为与格式保留不受影响。
- Falsification：若将带 CRLF 的 `plugins:\r\n  bizsim:\r\n    - name: foo\r\n      id: bar\r\n` 传入 `findBlockRow(..., 'bar')` 返回 `found: true`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { findBlockRow } from "./packages/bizsim-pack/scripts/bsim/profile-patch.mjs";
const crlfPatch = "plugins:\r\n  bizsim:\r\n    - name: foo\r\n      id: bar\r\n";
console.log(JSON.stringify(findBlockRow(crlfPatch, "bar")));
'
```

实测输出：`{"found":false,"unsupported":null}`。

## 本该红的检查

`tests/` 中所有 `profile-patch` 与 `bsim uninstall` 测试均使用纯 LF 文本。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-517-import-case-skips-validate-state-and-run-set-child-check
- 同组: BUG-517-import-case-skips-validate-state-and-run-set-child-check, BUG-506-calc-unit-scale-and-monthly-period-check-gaps, BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks, BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall

## 修好判据

- 永久回归: tests/installation/profile-patch.spec.mjs :: findBlockRow, hasBlockRow, and removeRows handle CRLF line endings cleanly
- 边界保持绿色: LF `cordis.patch.yml` reads/removes and unchanged patches keep byte identity.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="handle CRLF line endings cleanly" tests/installation/profile-patch.spec.mjs` -> failed (`null !== '/tmp/crlf-docs'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall`

```diff
--- a/packages/bizsim-pack/scripts/bsim/profile-patch.mjs
+++ b/packages/bizsim-pack/scripts/bsim/profile-patch.mjs
@@ -38,15 +38,13 @@ function entryId(line) {
 }
 
-function splitLines(patch) {
-  return String(patch ?? '').replace(/\r\n?/g, '\n').split('\n');
-}
-
 function flowWorkspaceRow(patch) {
-  return splitLines(patch)
+  return String(patch ?? '')
+    .split('\n')
     .some((line) => /^\s*-\s*\{[^\n]*\bid\s*:\s*['"]?workspace-controller\b/.test(line));
 }
 
 function nonEmptyFlowArray(patch) {
-  const text = splitLines(patch)
+  const text = String(patch ?? '')
+    .split('\n')
     .map((line) => line.trim())
     .filter((line) => line && !line.startsWith('#')) // bizsim-lint-allow no-md-structure-rederive: YAML comment prefix in cordis.patch.yml
@@ -63,5 +61,5 @@ export function findBlockRow(patch, id) {
     return { found: false, unsupported: 'flow-style workspace-controller row' };
   }
-  const lines = splitLines(patch);
+  const lines = String(patch ?? '').split('\n');
   /** @type {{ id: string, documentsDirectory: string | null, disabled: boolean } | null} */
   let current = null;
@@ -100,5 +98,5 @@ function splitRows(patch) {
   const blocks = [];
   let current = null;
-  for (const line of splitLines(patch)) {
+  for (const line of String(patch ?? '').split('\n')) {
     if (indentation(line) === 0 && /^-\s+/.test(line)) {
       current = { lines: [line] };
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-case-import-calc-cli-and-patch/`
- `packages/bizsim-pack/scripts/bsim/profile-patch.mjs` (`splitLines`, `findBlockRow`, `splitRows`, `removeRows`)
- `tests/installation/profile-patch.spec.mjs`
