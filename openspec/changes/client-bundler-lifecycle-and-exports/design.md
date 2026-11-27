# Design: client-bundler-lifecycle-and-exports

## Context

`packages/bizsim-pack/src/client/` 下的 24 个 `.mjs` 模块是完整的标准 ES 模块图，但此前 `tools/build/client.mjs` 仅按手工列表 `ORDER` 逐文件拼接并用单行正则删除 `import ...;` 与 `export ` 前缀，既不支持多行导入导出，也会在两模块使用同名顶层辅助变量时产生冲突；同时构建产物写回 `src/client/` 目录下的 `client.js`，迫使 `package.json#files` 二次反选。此外，客户端插件卸载未清理模块级缓存，`createClient` 暴露了 18 个测试专用内部符号，且 `static-shapes` 的 `--strictNullChecks` 仅覆盖 21/115 个源码文件。

## Goals / Non-Goals

**Goals:**
- 使用固定工作区已安装的 `rolldown`（通过 `vendor/dsh` -> `tsdown` -> `rolldown` 确定性解析，零网络请求）将 `src/client/index.mjs`（或传入的临时入口目录）编译为 `packages/bizsim-pack/client/client.js` 经典加载器包装脚本。
- 在 `registration.mjs` 的 `apply(ctx)` 中新增 `ctx.effect` 清理回调，在插件 Fiber dispose 时调用 `resetStore()` 与 `resetSettings()`。
- 将 `src/client/index.mjs#createClient` 返回值收窄为 `{ apply, inject }`；`tests/helpers/client-bundle.mjs` 与 `probes/e2e/dom-replay.mjs` 直接从 `src/client/*.mjs` 源码模块组装测试辅助表。
- 修复剩余 11 个源码模块的空值收窄问题，将 `STRICT_FILES` 扩展至覆盖 `checkedFiles(repoRoot())` 的全部 115 个模块。

**Non-Goals:**
- 不启用代码压缩混淆（保持 `minify: false` 以便审计与源码可读性）。
- 不修改任何宿主 `vendor/dsh` 代码或新增外部 npm 下载依赖。

## Decisions

1. **`rolldown` 确定性包装器输出**：
   - `buildClient({ entryFile } = {})` 调用 `rolldown({ input: entryFile, treeshake: false })` 并 `generate({ format: 'cjs', minify: false })` 生成标准 CommonJS 模块体（导出 `exports.createClient = createClient`），随后包裹在 `window.__ModuleLoader__.load({ id: 'dsh-bizsim-pack', factory: function (require) { var exports = {}; ... return exports.createClient(_react, _dshPrimitives); } })` 闭包中。
   - 支持传入自定义 `entryFile`，使单元测试可在临时目录构造包含多行 `import {\n  ...\n}`、重命名 `export { a as b }` 与跨模块同名局部变量的真实模块图，直接验证 AST 打包器的语法完备性。
2. **源码与产物物理分离（`src/client/*.mjs` vs `client/client.js`）**：
   - `packages/bizsim-pack/package.json#files` 声明 `"!src/client/**"` 与 `"client/client.js"`，`exports["./client"]` 指向 `"./client/client.js"`；`src/lib/pack-id.mjs` 的 `SURFACE` 与 `BEHAVIOR_SURFACE` 纳入 `'client'`；`checks/release/artifact.mjs` 禁止任何 `src/client/**` 文件进入发布包。
   - `checks/test/run.mjs` 的主机覆盖率排除项补充 `--test-coverage-exclude=packages/bizsim-pack/client/**`，确保生成产物不混入主机覆盖率分母。
3. **100% `strictNullChecks` 覆盖**：
   - `STRICT_FILES` 直接由 `checkedFiles(repoRoot())` 导出（保留 `M33` 变异锚点行精确不变），任何未来新增到 `src/` 或 `scripts/` 的模块自动进入 `strictNullChecks` 门禁，不再存在豁免漏网。

## Alternatives

- **用 TypeScript `ts.transpileModule` 自行手写模块拼接器**：失败原因——`transpileModule` 仅做单文件语法降级，不具备跨模块作用域重命名（scope hoisting collision avoidance），遇到两文件同名局部函数仍会互相覆盖；`rolldown` 已随固定 `vendor/dsh` 工具链就绪，是真正的工业级 ESM 打包器。
- **保留 `createClient` 上的 18 个内部辅助属性**：失败原因——浏览器运行态 `window.__ModuleLoader__` 会持有整个返回对象，将内部视图构建函数暴露给宿主与其他插件构成隐式耦合面；测试从 `src/client/*.mjs` 直接导入既获得完整类型检查又保持运行时接口最小化。

## Risks / Trade-offs

- [`rolldown` 生成代码使用双引号与多行字面量排版，影响正则扫包文本的旧契约断言] → 同步对齐 `tests/contracts/locale-default.spec.mjs` 与 `tests/contracts/cockpit-first-screen.spec.mjs` 中的空白/引号无关匹配，保留等价语义断言。
- [客户端源码文件（如 `surfaces/cases.mjs`）存在 400 行硬预算] → 空值收窄修复保持单行紧凑表达，确保每个客户端模块严格 `<= 400` 行。

## Migration Plan

移除 `packages/bizsim-pack/src/client/` 下的旧生成文件 `client.js`，生成并追踪 `packages/bizsim-pack/client/client.js`；重录组装表面快照、分发摘要与变异基线。
