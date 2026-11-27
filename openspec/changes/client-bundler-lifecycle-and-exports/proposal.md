# Proposal: client-bundler-lifecycle-and-exports

## Why

十三维接手评估在客户端插件工程化（Dim 3）、代码静态安全与模块卫生（Dim 8）及构建管线可靠性（Dim 11）上识别出四项缺口（源单：[`2026-11-28-client-bundler-lifecycle-and-exports`](../../../_backlog/issues/2026-11-28-client-bundler-lifecycle-and-exports.md)）：
1. `tools/build/client.mjs` 使用手工数组 `ORDER` 顺序拼接 + 单行正则剥离 `import`/`export`，无法处理多行 `import {\n ...\n}`、`export { ... }` 或跨文件同名局部标识符；且生成产物旧置于 `packages/bizsim-pack/src/client/` 下与源码混放于同一目录。
2. `packages/bizsim-pack/src/client/registration.mjs` 在插件 Fiber 卸载/重载时未调用 `resetStore()` 与 `resetSettings()`，残留旧会话缓存、轮询状态与自动展开标记。
3. `packages/bizsim-pack/src/client/index.mjs` 的 `createClient` 向浏览器插件加载器暴露了 18 个仅供测试使用的内部符号，偏离宿主客户端插件 `{ apply, inject }` 最小导出契约。
4. `checks/gates/static-shapes.mjs` 的 `--strictNullChecks` 棘轮 `STRICT_FILES` 仅覆盖 21/115 个源码文件（约 18%），其余 94 个文件缺少空值安全静态门禁。

## 可观察断言

- 入口: `pnpm build:client`、`pnpm verify`（含 `static-shapes`、`pack`、`pack-artifact`、`pack-install`）及客户端契约测试
- 看到: `tools/build/client.mjs` 经 `rolldown` AST 编译输出 `packages/bizsim-pack/client/client.js`（原生支持多行 ESM 语法，且 `src/client/**` 源码零混入 tarball）；客户端 Fiber 卸载自动清空 `store` 与 `settings` 缓存；浏览器产物仅导出 `{ apply, inject }`；`STRICT_FILES` 100% 覆盖全部 `checkedFiles`。
- 反例: 在任意受检源码模块引入未收窄的 `null` 解引用（如 `name.length` where `name: string | null`）或在客户端模块写入多行 `import {\n  ...\n}`，`checkStaticShapes` 必须报红拦截前者而 `buildClient` 必须无损编译后者。

## What Changes

- 重写 `tools/build/client.mjs`，复用固定工作区中已安装的真实 AST 打包器 `rolldown` 从 `packages/bizsim-pack/src/client/index.mjs` 编译生成 `packages/bizsim-pack/client/client.js`，移除手工 `ORDER` 与 `packages/bizsim-pack/src/client/` 下的旧 `client.js`；同步更新 `packages/bizsim-pack/package.json`、`src/lib/pack-id.mjs`、`checks/release/artifact.mjs`、`checks/gates/pack.mjs`、`checks/gates/docs-links.mjs`、`checks/gates/document-only.mjs`、`checks/test/run.mjs`、探针与文档引用。
- 在 `packages/bizsim-pack/src/client/registration.mjs` 注册 `ctx.effect` dispose 回调调用 `resetStore()` 与 `resetSettings()`；将 `packages/bizsim-pack/src/client/index.mjs` 的 `createClient` 返回值收窄为 `{ apply, inject }`，更新 `tests/helpers/client-bundle.mjs` 与 `probes/e2e/dom-replay.mjs` 直接从 `src/client/*.mjs` 按需导入测试辅助器。
- 修复剩余 11 个源码模块的可空解引用与 JSDoc 类型标注，在 `checks/gates/static-shapes.mjs` 将 `STRICT_FILES` 扩展为完整 `checkedFiles(repoRoot())`（100% 源码模块覆盖）。
- 明确不做：不新增联网构建依赖，不修改 `vendor/dsh`，不改变任何 UI 字典文案或交互语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `distribution`: 将客户端预构建包路径契约从 `src/client/` 下的旧 `client.js` 更新为独立目录 `client/client.js`（纳入 `behaviorDigest` 并彻底禁止任何 `src/client/**` 构建输入进入 tarball）。
- `cockpit`: 新增客户端插件 Fiber 卸载时重置 `store`/`settings` 缓存及浏览器产物仅导出 `{ apply, inject }` 的契约要求。

## Impact

- Owner files: `tools/build/client.mjs`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `checks/release/artifact.mjs`, `checks/gates/static-shapes.mjs`, `checks/gates/pack.mjs`, `checks/gates/document-only.mjs`, `checks/test/run.mjs`
- Compatibility: `exports["./client"]` 仍对外暴露同一子路径名 `./client`（DSH 挂载入口 `dsh-bizsim-pack/client.js` 不变）；包摘要、组装表面快照与变异基线随改动同步刷新。
- Acceptance: `pnpm build:client`、`pnpm verify`、`pnpm test:spec`、`pnpm test:checks` 与 `dom-replay.mjs` 全绿。

## Decomposition

- source_issue: 2026-11-28-client-bundler-lifecycle-and-exports
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 客户端 AST 打包、独立输出目录、Fiber dispose 清理、导出收窄与全量 `strictNullChecks` 共同收敛客户端与静态门禁工程质量，合并为单次变更一次性重生成 `client/client.js` 与分发基线。
- not_split_because: 迁移 `client/client.js` 与收窄 `createClient` 均直接决定同一个客户端构建产物的内容与测试契约，拆分将造成重复构建与快照刷新。
- landing_order: 1/1

## Change Focus

- primary owner: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `checks/gates/static-shapes.mjs`
- seam: gate
- bounded question: 如何用离线可用的真实 AST 打包器与 100% `strictNullChecks` 彻底消除正则拼接脆弱性、源码/产物混放、插件重载缓存残留、过宽导出与空值盲区？
- adjacent contracts: `checks/release/artifact.mjs`, `packages/bizsim-pack/src/lib/pack-id.mjs`, `tests/helpers/client-bundle.mjs`, `probes/e2e/dom-replay.mjs`
- evidence seam: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/gates/static-shapes.test.mjs`
- not in scope: 最终跨波次全量门禁、覆盖率与真浏览器总验收（第五波）
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/build/client.mjs`, `packages/bizsim-pack/src/client/index.mjs`, `checks/gates/static-shapes.mjs`
- discovery entry: `pnpm build:client`, `pnpm verify`, `docs/reference/spec-trace.md`
- earliest capture layer: `tests/contracts/client-modules.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/gates/static-shapes.test.mjs`
