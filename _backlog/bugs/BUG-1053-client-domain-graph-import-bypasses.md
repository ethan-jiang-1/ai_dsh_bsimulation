---
status: 修就绪
opened: 2026-12-23
severity: P0
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
---

# BUG-1053: verify-client-domain-graph ignores dynamic import(), ImportTypeNode, and escaping re-entry paths

## 症状

`checks/gates/verify-client-domain-graph.ts` (`checkClientDomainGraph`) enforces zero sibling-domain imports and zero import cycles under `packages/bizsim-pack/src/client/`. When two sibling domains cross-import and form a cycle via dynamic `import()`, `ImportTypeNode` (`import('...').B`), or `../../../src/client/<sibling>/...`, the gate returns `{"ok":true,"errors":[]}`.

## 根因

1. `collectRelativeImports()` inspects only static `ts.isImportDeclaration` and `ts.isExportDeclaration` nodes, ignoring dynamic `import(...)`, `require(...)`, `import.meta.resolve(...)`, `import x = require(...)`, and `ts.isImportTypeNode`.
2. `resolveImport()` returns `null` whenever the normalized path starts with `../`, even when the relative path escapes `client/` and re-enters `packages/bizsim-pack/src/client/<other-domain>/...`.

Boundary: imports from `contract/`, top-level assembly files (`index.ts`, `registration.ts`, `apply.ts`), and genuine non-client relative imports (e.g. `../../shared/...`) must continue to be allowed.

## 复现

Run `checkClientDomainGraph(tmp)` on a temp root containing:
- `<tmp>/packages/bizsim-pack/src/client/cases/a.ts`: `export const load = () => import('../decision/b.ts')`
- `<tmp>/packages/bizsim-pack/src/client/cases/c.ts`: `export type T = import('../decision/b.ts').B`
- `<tmp>/packages/bizsim-pack/src/client/cases/d.ts`: `import { B } from '../../../src/client/decision/b.ts'\nexport { B }`
- `<tmp>/packages/bizsim-pack/src/client/decision/b.ts`: `export const B = 1\nexport const back = () => import('../cases/a.ts')`

Observed output:
```json
{"ok":true,"errors":[]}
```

Expected output: `ok: false` reporting sibling-domain layering violations (`cases -> decision` and `decision -> cases`) and the import cycle.

## 本该红的检查

检查面：客户端分层架构门禁（AST 覆盖）。`collectRelativeImports` 仅遍历静态 `import`/`export` 声明且 `resolveImport` 未将逃逸后重新进入 `src/client/` 的路径归一化解析回来。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/ts-structural-guards.test.ts :: client-domain-graph catches dynamic imports, import types, and repo re-entry paths
- 必须保持：`contract/`、`src/shared/` 与顶层装配文件边继续合法。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1053`（反向补丁待落修时填）

## 修复关联

- `checks/gates/verify-client-domain-graph.ts`
- `checks/gates/host-boundary.ts`
- `checks/gates/ts-ast.ts`
