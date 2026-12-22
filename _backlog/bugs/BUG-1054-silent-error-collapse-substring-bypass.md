---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
---

# BUG-1054: document-only no-silent-error-collapse bypassed by single-letter catch (e) substring match and nested/aliased sentinel return

## 症状

`checks/gates/document-only.ts` (`violationsIn`, rule `no-silent-error-collapse`) forbids `catch` blocks from returning sentinel defaults (`null`, `false`, `undefined`, `[]`, `{}`) without checking error code/type or reporting the caught error. All 4 bypassing patterns below return `[]` (0 violations).

## 根因

1. `catchReportsError()` checks `callText.includes(errName) && (callText.includes('push') || callText.includes('warn') || callText.includes('error') || callText.includes('reject'))`. For the most common catch identifier `e`, `callText.includes('e')` matches unrelated words like `errors.push('ignored')` or `console.warn('failed')` even though `e` is never referenced.
2. In the partial-catch tail check (`checkSilentErrorCollapse`), the gate only inspects direct top-level `ReturnStatement`s with literal sentinel expressions (`if (true) return null` and `const out = null; return out` both pass).

Boundary: genuine error reporting (`errors.push(err.message)`, `logger.warn(err)`, `throw err`) and properly guarded partial catches that rethrow unknown errors must remain green.

## 复现

Call `violationsIn(src, 'packages/bizsim-pack/src/lib/example.ts')` on each snippet:
1. `export function f() { const errors: string[] = []; try { return JSON.parse('x') } catch (e) { errors.push('ignored'); return null } }\n`
2. `export function f() { try { return JSON.parse('x') } catch (e) { console.warn('failed'); return null } }\n`
3. `export function f() { try { return JSON.parse('x') } catch (err: any) { if (err.code === 'ENOENT') return null; if (true) return null } }\n`
4. `export function f() { try { return JSON.parse('x') } catch (err: any) { if (err.code === 'ENOENT') return null; const out = null; return out } }\n`

Observed output:
```text
singleLetterPush => []
singleLetterWarn => []
nestedIfSentinel => []
aliasedSentinel => []
```

Expected output: each snippet reports a `[no-silent-error-collapse]` violation.

## 本该红的检查

检查面：静态错误吞没门禁（语义断言）。`catchReportsError` 用子串匹配代替标识符 AST 引用检查，partial-catch 尾部检查未遍历嵌套分支或追踪局部哨兵绑定。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/document-only.test.ts :: no-silent-error-collapse ignores single-letter substring hits and catches wrapped partial-catch returns
- 必须保持：真正引用并上报异常对象的 `catch (e)` 与对未知错误 rethrow 的分支继续通过。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1054`（反向补丁待落修时填）

## 修复关联

- `checks/gates/document-only.ts`
