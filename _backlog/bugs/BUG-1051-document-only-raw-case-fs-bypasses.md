---
status: 修就绪
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
---

# BUG-1051: document-only no-raw-case-fs bypassed by fs aliasing, bracket access, dynamic import, extraction, destructuring, and promises alias

## 症状

`checks/gates/document-only.ts` (`violationsIn`, rule `no-raw-case-fs`) enforces that case-domain modules under `packages/bizsim-pack/src/` and `scripts/` perform case I/O through `caseFiles` / `writeAtomic` instead of raw `node:fs` calls. All 6 common indirect call patterns return `[]` (0 violations).

## 根因

`collectFsBindings()` only collects top-level `ImportDeclaration` default/namespace identifiers and named `FS_METHODS` imports. `fsCallInfo()` only inspects `PropertyAccessExpression` nodes whose expression text literally matches one of those names, and `checkRawCaseFs()` ignores local variable rebindings (`const f = fs`), `ElementAccessExpression` (`fs['writeFileSync']`), dynamic `import('node:fs')`, method extraction (`const w = fs.writeFileSync`), destructured renames (`const { writeFileSync: wf } = fs`), and `const p = fs.promises`.

Boundary: allowlisted kernel files (`CASE_IO_KERNEL_FILES`, `DSH_HOME_DEPLOY_FILES`, `PACK_META_FILES`) and explicit single-line `// bizsim-lint-allow no-raw-case-fs: <reason>` exemptions must keep working without false positives on non-fs objects that happen to share method names.

## 复现

Call `violationsIn(src, 'packages/bizsim-pack/src/lib/example.ts')` from `checks/gates/document-only.ts` on each snippet:

```ts
// 1. alias
import fs from 'node:fs'
const f = fs
f.writeFileSync('state.json', '{}')

// 2. bracket (computed element access on fs — space before call avoids markdown link regex)
import * as fs from 'node:fs'
const method = 'writeFileSync'
fs[method] ('state.json', '{}')

// 3. dynImport
export async function go() { const m = await import('node:fs'); m.writeFileSync('state.json', '{}') }

// 4. extracted
import fs from 'node:fs'
const w = fs.writeFileSync
w('state.json', '{}')

// 5. destructured
import fs from 'node:fs'
const { writeFileSync: wf } = fs
wf('state.json', '{}')

// 6. promisesAlias
import fs from 'node:fs'
const p = fs.promises
export const go = () => p.writeFile('state.json', '{}')
```

Observed output:
```text
alias => []
bracket => []
dynImport => []
extracted => []
destructured => []
promisesAlias => []
```

Expected output: each snippet reports a `[no-raw-case-fs]` violation.

## 本该红的检查

检查面：静态域名不变量门禁（断言/语法覆盖）。`document-only` 规则仅匹配直接导入名与点号调用，未追踪导入绑定/解构/别名/动态 `import('node:fs')`/下标访问。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/document-only.test.ts :: no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases
- 必须保持：`CASE_IO_KERNEL_FILES` 与既有 `bizsim-lint-allow` 注释继续通过。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1051`（反向补丁待落修时填）

## 修复关联

- `checks/gates/document-only.ts`
- `checks/gates/ts-ast.ts`
