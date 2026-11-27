---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:646001e5-1e2c-48be-9f80-903eeb950db8
review_note: Standards and Spec review APPROVED across 6ed9340a..bee068dd
---

# Issue: client-bundler-lifecycle-and-exports

## 问题与期望结果

十三维接手评估在客户端插件工程化（Dim 3）、代码静态安全与模块卫生（Dim 8）及构建管线可靠性（Dim 11）上识别出四项缺口：
1. `tools/build/client.mjs` 采用手工数组 `ORDER` 拼接 + 单行正则剥离 `import`/`export`，遇到多行 `import {\n ...\n}`、`export { ... }` 或跨文件同名局部标识符即静默产出损坏的 `client.js`；且生成产物旧置于 `packages/bizsim-pack/src/client/` 目录下与 `src/client/*.mjs` 源码混放，需依赖 `files` 否定后再重包含。
2. `packages/bizsim-pack/src/client/registration.mjs` 在插件 Fiber 卸载/禁用（`ctx.effect` dispose）时未调用 `resetStore()` 与 `resetSettings()`，导致宿主热重载或禁用再启用插件时残留旧会话轮询缓存、`passiveBySession`、`autoOpenedSessions` 与 `settingsCache`。
3. `packages/bizsim-pack/src/client/index.mjs` 的 `createClient` 将 18 个仅供测试使用的内部组件与纯函数一并暴露在浏览器插件工厂返回值上，扩大了客户端公共表面（宿主插件加载器仅消费 `{ apply, inject }`）。
4. `checks/gates/static-shapes.mjs` 的 `--strictNullChecks` 棘轮 `STRICT_FILES` 仅覆盖 21/115 个源码文件（约 18%），其余 94 个文件未纳入空值安全门禁。

期望结果：将 `tools/build/client.mjs` 升级为基于 `rolldown` 的真实 ESM AST 打包器并输出至独立目录 `packages/bizsim-pack/client/client.js`；补齐客户端插件 Fiber dispose 缓存重置；将 `createClient` 与浏览器产物导出收窄为 `{ apply, inject }`；并将 `STRICT_FILES` 推进至覆盖 100% `checkedFiles`（全部 115 个源码模块）。

## 当前情况

- `vendor/dsh` 工作区已固定安装 `rolldown`（经 `tsdown` 依赖树离线可用，无需联网请求 npm Registry）。
- `packages/bizsim-pack/package.json`、`src/lib/pack-id.mjs`、`checks/release/artifact.mjs`、`checks/gates/document-only.mjs`、`checks/test/run.mjs` 等仍引用 `src/client/` 下的旧 `client.js` 路径。
- 全仓 115 个 `checkedFiles` 中已有 83 个未入列文件可直接通过 `strictNullChecks`，仅余 11 个文件存在少量可空类型未收窄点。

## 未决问题

无。

## 下一步

通过单次契约变更 `client-bundler-lifecycle-and-exports` 完成客户端 AST 打包与路径分离、生命周期清理、导出收窄及全量 `strictNullChecks` 覆盖。

## 方案与取舍

1. **离线复用固定工作区中的 `rolldown` 真实 AST 打包器**：从 `packages/bizsim-pack/src/client/index.mjs` 入口解析完整模块图（无需手工维护 `ORDER` 拼接顺序，原生支持多行 `import`/`export` 与作用域隔离），外包一层确定性的 `window.__ModuleLoader__.load({ id: 'dsh-bizsim-pack', factory: function (require) { ... } })`，输出至 `packages/bizsim-pack/client/client.js`，并移除 `src/client/` 下的旧 `client.js`。
2. **Fiber dispose 清理与 `{ apply, inject }` 最小导出**：在 `registration.mjs` 注册 `ctx.effect` 清理回调调用 `resetStore()` 与 `resetSettings()`；`createClient` 仅返回 `{ apply, inject }`，测试辅助器 `tests/helpers/client-bundle.mjs` 与 `probes/e2e/dom-replay.mjs` 改为直接从 `src/client/*.mjs` 源码模块按需导入内部辅助函数。
3. **100% `checkedFiles` 严格空值检查**：修复剩余 11 个源码文件中的可空解引用与 JSDoc 类型标注，使 `STRICT_FILES` 动态覆盖全部 `checkedFiles(root)`。

## 验收标准

- AC1: `tools/build/client.mjs` 使用 `rolldown` AST 打包器输出至独立目录 `packages/bizsim-pack/client/client.js`（原生支持多行 ESM 语法），包清单、身份摘要与发布门禁全面对齐新路径且严禁 `src/client/**` 混入 tarball -> `tests/contracts/client-modules.spec.mjs` :: `client.js is the fresh rolldown AST build of the module graph and compiles multiline ESM syntax`
- AC2: 客户端插件卸载时通过 `ctx.effect` 清理回调重置 `store` 与 `settings` 缓存，且 `createClient` 与打包产物仅导出 `{ apply, inject }` -> `tests/contracts/cockpit-client.spec.mjs` :: `disposing the client plugin fiber resets store and settings caches`
- AC3: `checks/gates/static-shapes.mjs` 对全部 `checkedFiles`（100% 产品与客户端源码模块）强制执行 `--strictNullChecks` 且零错误通过 -> `tests/checks/gates/static-shapes.test.mjs` :: `strictFiles check covers all checkedFiles and catches unguarded nullable dereferences`

## Change map

- change_count: 1
- changes: client-bundler-lifecycle-and-exports
- why_this_many: 客户端构建器升级、产物路径迁移、`createClient` 导出收窄、Fiber dispose 清理与静态类型门禁共同作用于 `src/client/` 模块图与发布表面，合并为 1 个契约变更一次性更新产物、快照与基线。
- not_split_because: 迁移 `client/client.js` 与收窄 `createClient` 导出会同时改变同一个生成 bundle 及其契约测试，拆分会导致重复重切分发包与快照。
- landing_order: 1/1 (`client-bundler-lifecycle-and-exports`)

## 落地关联

- change: `client-bundler-lifecycle-and-exports` (archived 2026-11-28)
- AC1: `tests/contracts/client-modules.spec.mjs` :: `client.js is the fresh rolldown AST build of the module graph and compiles multiline ESM syntax`
- AC2: `tests/contracts/cockpit-client.spec.mjs` :: `disposing the client plugin fiber resets store and settings caches`
- AC3: `tests/checks/gates/static-shapes.test.mjs` :: `strictFiles check covers all checkedFiles and catches unguarded nullable dereferences`
