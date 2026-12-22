---
status: 已修
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
review: agent
reviewed: 2026-12-23
reviewer: subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
review_note: pnpm backlog:prove-red BUG-1049-host-boundary-regex-import-bypasses -> RED (Expected values to be strictly equal) / GREEN (tests/checks/gates/repo-gates.test.ts :: host-boundary rejects side-effect, require, commented dynamic import, and resolve forms); approved by subagent:fc1655f8-bdd5-453d-ae1d-f3481fe5bb56
---

# BUG-1049: host-boundary regex checks miss 6 of 7 vendor/dsh and scripts/bsim import forms

## 症状

`checks/gates/host-boundary.ts` (`checkHostBoundary`) is supposed to forbid `packages/bizsim-pack` code from importing `vendor/dsh` internals and forbid `packages/bizsim-pack/src/` from importing `scripts/bsim`. In a synthetic fixture containing 6 violating import forms (side-effect `import`, `require()`, commented dynamic `import(/* c */ ...)`, `import.meta.resolve(...)`, and dynamic/side-effect `scripts/bsim` imports), `checkHostBoundary(tmp)` returns `{"ok":true,"errors":[]}` instead of failing with boundary violations.

## 根因

`checkHostBoundary` parses the TypeScript AST via `collectModuleSpecifiers()` to check `experimentalSet`, but checks `vendor/dsh` and `scripts/bsim` using raw text regexes (`/from\s+['"][^'"]*vendor\/dsh/`, `/import\s*\(['"][^'"]*vendor\/dsh/`, and `/from\s+['"][^'"]*scripts\/bsim/`). Any module reference that omits `from` (side-effect import), uses `require()` / `import.meta.resolve()` / `import.meta.resolve`, inserts a comment inside `import(/* c */ '...')`, or dynamically imports `scripts/bsim` bypasses the regex without being routed through `collectModuleSpecifiers()`.

Boundary: existing detections for static `from '...vendor/dsh...'`, bare `import('...vendor/dsh...')`, `from '...scripts/bsim...'`, `experimentalSet`, and `checkZeroApproval` must keep failing. Legitimate string literals in comments, tests, or documentation outside import specifiers must not trigger false positives.

## 复现

Run via `pnpm exec tsx` against a temp root containing `<tmp>/vendor/dsh/packages/experimental/exp-pkg/package.json` (`{"name":"@deepseek-ai/exp-pkg"}`) and these files under `<tmp>/packages/bizsim-pack/src/`:
- `bad1.ts`: `import '../../../vendor/dsh/packages/foo/index.js'`
- `bad2.ts`: `const m = require('../../../vendor/dsh/packages/foo/index.js'); export { m }`
- `bad3.ts`: `import '../../scripts/bsim/args.ts'`
- `bad4.ts`: `export const load = () => import(/* c */ '../../../vendor/dsh/packages/foo/index.js')`
- `bad6.ts`: `export const r = import.meta.resolve('../../../vendor/dsh/packages/foo/index.js')`
- `bad7.ts`: `export const load = () => import('../../scripts/bsim/args.ts')`

Observed output:
```json
{"ok":true,"errors":[]}
```

Expected output: `ok: false` with 6 violations naming `bad1.ts`, `bad2.ts`, `bad3.ts`, `bad4.ts`, `bad6.ts`, and `bad7.ts`. (Only `export type T = import('../../../vendor/dsh/packages/foo/index.js').Foo` tripped the regex in the full 7-file trial.)

## 本该红的检查

检查面：静态边界门禁（断言覆盖）。`checks/gates/host-boundary.ts` 已有 `collectModuleSpecifiers()` AST 采集函数，却只把它用于 `experimentalSet`，对 `vendor/dsh` 与 `scripts/bsim` 退化为正则表达式；相关测试仅覆盖 `import ... from` 和无注释 `import('...')`，未覆盖副作用导入、`require()`、注释动态导入、`import.meta.resolve()` 与动态 `scripts/bsim` 导入。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060（runner/router 执行完整性）; BUG-1061（prompt/scaffold 与 runtime 漂移）

## 修好判据

- 永久回归: tests/checks/gates/repo-gates.test.ts :: host-boundary rejects side-effect, require, commented dynamic import, and resolve forms
- 必须保持：合法的 `@deepseek-ai/*` 公共槽位导入与非导入字符串字面量继续通过，`checkZeroApproval` 继续生效。

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/checks/gates/repo-gates.test.ts :: host-boundary rejects side-effect, require, commented dynamic import, and resolve forms` 失败（见 `prove-red --batch`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-1049-host-boundary-regex-import-bypasses`（反向补丁见下）。

```diff
diff --git b/checks/gates/host-boundary.ts a/checks/gates/host-boundary.ts
index b056ccb4..f698cb3e 100644
--- b/checks/gates/host-boundary.ts
+++ a/checks/gates/host-boundary.ts
@@ -59,20 +59,19 @@ export function checkHostBoundary(root: string): { ok: boolean; errors: string[]
     const rel = path.relative(root, file)
     const packRel = path.relative(pack, file)
     const text = fs.readFileSync(file, 'utf8')
-    const specs = collectModuleSpecifiers(rel, text)
-    if (specs.some(spec => /(?:^|[\\/])vendor[\\/]dsh(?:[\\/]|$)/.test(spec))) {
+    if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
       errors.push(
         `${rel} imports vendor/dsh internals `
         + '(remove the vendor/dsh import; record host gaps in _backlog/issues/ and consume public DSH slots instead)',
       )
     }
-    if (packRel.startsWith('src/') && specs.some(spec => /(?:^|[\\/])scripts[\\/]bsim(?:[\\/]|$)/.test(spec))) {
+    if (packRel.startsWith('src/') && /from\s+['"][^'"]*scripts\/bsim/.test(text)) {
       errors.push(
         `${rel} imports the CLI tree from the host half `
         + '(extract shared helpers into packages/bizsim-pack/src/lib/ instead)',
       )
     }
-    for (const spec of specs) {
+    for (const spec of collectModuleSpecifiers(rel, text)) {
       const rootPkg = toRootPackageName(spec)
       if (experimentalSet.has(rootPkg)) {
         errors.push(
```

## 修复关联

- `checks/gates/host-boundary.ts`
- `checks/gates/ts-ast.ts`
- `checks/gates/zero-approval.ts`
