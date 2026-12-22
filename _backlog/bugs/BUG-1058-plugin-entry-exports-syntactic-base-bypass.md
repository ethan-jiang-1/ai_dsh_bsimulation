---
status: 修就绪
opened: 2026-12-23
severity: P1
source: toolchain
fix: round6-harness-gates-and-runners
family: round6-static-gate-bypass
---

# BUG-1058: verify-plugin-entry-exports syntactic endsWith('Error')/.Service check exempts arbitrary exported classes

## 症状

`checks/gates/verify-plugin-entry-exports.ts` (`analyzePluginEntryExports`) forbids plugin entry files from exporting runtime values beyond Loader fields `{ name, inject, Config, apply }` (plus genuine `Service` / `Error` subclasses). Any arbitrary helper class that extends a local dummy class named `*Error` or `*.Service` passes with `errors: []`.

## 根因

The heritage-clause check uses `baseName === 'Service' || baseName.endsWith('.Service') || baseName === 'Error' || baseName.endsWith('Error')` purely on syntactic identifier text, without checking whether the base class actually resolves to built-in `Error` or `cordis`/`@deepseek-ai/*` `Service`.

Boundary: real `export class MyPluginError extends Error` and `export class MyService extends Service` (imported from `cordis` / public host package) must remain allowed.

## 复现

Call `analyzePluginEntryExports('packages/bizsim-pack/src/index.ts', src, 'dsh-bizsim-pack')` with:
```ts
class FakeError {}
const fake = { Service: class {} }
export const apply = () => {}
export class ArbitraryHelper extends FakeError {}
export class ArbitraryHelper2 extends fake.Service {}
```

Observed output:
```json
{"errors":[],"reportedNames":[]}
```

Expected output: errors rejecting `ArbitraryHelper` and `ArbitraryHelper2` as non-Loader runtime exports.

## 本该红的检查

检查面：插件入口导出契约门禁（绑定真实性）。测试仅覆盖普通函数/对象导出与直接 `extends Error`/`extends Service`，未覆盖同名本地伪造基类。

## 修复编组

- 编组: cluster
- 共同契约: 静态门禁必须基于真实 AST/语义绑定判断违规，不能用脆弱正则或字面量白名单放行等价绕过形式。
- 同组: BUG-1049, BUG-1051, BUG-1052, BUG-1053, BUG-1054, BUG-1055, BUG-1056, BUG-1058, BUG-1059
- 不并组: BUG-1050, BUG-1057, BUG-1060; BUG-1061

## 修好判据

- 永久回归: tests/checks/gates/ts-structural-guards.test.ts :: plugin-entry-exports rejects classes extending fake Error or Service bindings
- 必须保持：继承真实全局 `Error` 或导入 `Service` 的导出类继续允许。

## 红绿证据

- 先红: 待落修时补齐（当前 `调查中`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1058`（反向补丁待落修时填）

## 修复关联

- `checks/gates/verify-plugin-entry-exports.ts`
