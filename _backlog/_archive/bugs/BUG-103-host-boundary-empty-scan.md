---
status: 已修
opened: 2026-11-17
severity: P2
fix: gate-observation-integrity
review: agent
reviewed: 2026-11-17
reviewer: subagent:bde57df3-6a3c-4daf-a4f2-65ca40d3f70e
review_note: backlog:prove-red BUG-103-host-boundary-empty-scan RED then GREEN (its own regression, see 红绿证据); review: subagent review of the cluster, findings addressed before archive
---

# BUG-103: host-boundary passes when the pack source tree is empty

## 症状

`checkHostBoundary(root)` 扫描 `packages/bizsim-pack` 下的代码文件，检查它们是否越过
host 边界（import `vendor/dsh` 内部、或 `src/` import CLI 树）。扫描到一个文件都没有时，
它返回 `{ ok: true, errors: [] }`。

这是 [CHARTER](../../CHARTER.md) §3 点名的反模式（"empty-array-only checks"），也是
[checks/gates/static-shapes.mjs](../../checks/gates/static-shapes.mjs) 早已写下的规则：
"an empty input is a failure, not a pass ... an empty input proves nothing"；以及
[docs/surface-contract.md](../../docs/surface-contract.md) 的迁移教训："an input is
missing or empty, which must fail rather than pass by scanning nothing"。

Observed：空 pack 返回 `{ ok: true }`。Expected：红，错误说明扫描没有看到任何代码文件。

## 根因

Trigger：`packages/bizsim-pack` 缺失，或该树下没有任何 `*.mjs|js|ts|tsx`。
Mechanism：`checks/gates/host-boundary.mjs` 的 `checkHostBoundary` 用
`walk(pack)` 收集文件、按扩展名过滤，然后 `for (const file of codeFiles)` 检查；
`walk` 对不存在的目录返回 `[]`，而函数没有 `codeFiles.length === 0` 的断言。
于是"没有东西可违反"被当成"没有违反"——门禁对空输入永久绿。Owner：
`checks/gates/host-boundary.mjs`。

Boundary：真实的越界 import（`vendor/dsh` 内部、`src/` → `scripts/bsim`）仍必须红；
`product-files`/`static-shapes` 的既有空输入断言不变。
Falsifier：让扫描根为空时门禁红；这个观察就不成立。

## 复现

```sh
T=$(mktemp -d); mkdir -p "$T/packages/bizsim-pack"
node --input-type=module -e "
import { checkHostBoundary } from './checks/gates/host-boundary.mjs';
console.log(JSON.stringify(checkHostBoundary(process.argv[1])));
" "$T"
rm -rf "$T"
```

Observed: `{"ok":true,"errors":[]}`。Expected: 红，错误命名空的扫描根。

## 本该红的检查

`host-boundary` 自己。漏的是**断言**：既有负例只覆盖"扫到的文件里有越界 import"，
没有覆盖"一个文件也没扫到"。同一原语在 `dev-isolation` 也漏了
（[BUG-096](BUG-096-dev-isolation-empty-scan.md)），本卡是 `walk` + 无 witness 的第二个实例。

## 修复编组

- 编组: cluster
- 共同契约: a gate must observe what it claims to judge: a match must be a file, and a scan root that yields nothing is red, not green.
- 同组: BUG-096（primary）, BUG-097, BUG-098
- 不并组: BUG-099/100/102 是"范围"族（清单漏项）；BUG-101 是"身份"族。

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.mjs` :: `a host-boundary scan over no code files is red`
  同时保持两条越界负例（`vendor/dsh` internals、`src/` → `scripts/bsim`）为红；
  正常 pack 树为零错误。

## 红绿证据

- 先红: `node --test --test-name-pattern="a host-boundary scan over no code files is red" tests/checks/gates/repo-gates.test.mjs` -> empty host-boundary scan must go red / true !== false（空 pack 返回 ok）
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-103-host-boundary-empty-scan`（反向补丁见下）

```diff
diff --git b/checks/gates/host-boundary.mjs a/checks/gates/host-boundary.mjs
index e8eb9c3..12cfe83 100644
--- b/checks/gates/host-boundary.mjs
+++ a/checks/gates/host-boundary.mjs
@@ -5,13 +5,8 @@ import { walk } from './lib.mjs';
 export function checkHostBoundary(root) {
   const errors = [];
   const pack = path.join(root, 'packages/bizsim-pack');
-  const codeFiles = walk(pack).filter((file) => /\.(mjs|js|ts|tsx)$/.test(file));
-  // A pack with no source is not a clean pack: the scan observed nothing, so it
-  // cannot claim the boundary held (`static-shapes`' empty-input rule, CHARTER §3).
-  if (codeFiles.length === 0) {
-    errors.push('packages/bizsim-pack: no code files found (an empty scan proves nothing)');
-  }
-  for (const file of codeFiles) {
+  for (const file of walk(pack)) {
+    if (!/\.(mjs|js|ts|tsx)$/.test(file)) continue;
     const text = fs.readFileSync(file, 'utf8');
     if (/from\s+['"][^'"]*vendor\/dsh/.test(text) || /import\s*\(['"][^'"]*vendor\/dsh/.test(text)) {
       errors.push(`${path.relative(root, file)} imports vendor/dsh internals`);
```

## 修复关联

fixed by `gate-observation-integrity`；落地 `checks/gates/host-boundary.mjs`（空扫描 witness）。同类位置：`checks/gates/dev-isolation.mjs`（BUG-096，同一原语）。
