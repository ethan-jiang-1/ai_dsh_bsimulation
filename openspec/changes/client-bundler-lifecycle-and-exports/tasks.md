# Tasks

## 1. 客户端 `rolldown` AST 打包器与独立输出路径 `client/client.js`（AC1）

- [x] 1.1 在 `tests/contracts/client-modules.spec.mjs` 先写红灯测试：验证 `packages/bizsim-pack/client/client.js` 由 `rolldown` AST 编译生成、原生支持多行 `import`/`export` 与跨文件同名局部变量隔离，且仅导出 `{ apply, inject }`
- [x] 1.2 重写 `tools/build/client.mjs` 使用 `rolldown` 输出至 `packages/bizsim-pack/client/client.js`，移除 `packages/bizsim-pack/src/client/` 下的旧 `client.js`，同步更新 `packages/bizsim-pack/package.json`、`src/lib/pack-id.mjs`、`checks/release/artifact.mjs`、`checks/gates/pack.mjs`、`checks/gates/docs-links.mjs`、`checks/gates/document-only.mjs`、`checks/test/run.mjs`、`probes/e2e/dom-replay.mjs`、测试套件与文档引用

## 2. 客户端 Fiber dispose 缓存清理与 `{ apply, inject }` 导出收窄（AC2）

- [x] 2.1 在 `tests/contracts/cockpit-client.spec.mjs` 先写红灯测试：断言执行 `apply(ctx)` 注册的 `ctx.effect` dispose 回调后 `store`、`passiveBySession`、`autoOpenedSessions` 与 `settingsCache` 全部清空
- [x] 2.2 在 `packages/bizsim-pack/src/client/registration.mjs` 注册 dispose 缓存重置回调，收窄 `packages/bizsim-pack/src/client/index.mjs#createClient` 仅返回 `{ apply, inject }`，更新 `tests/helpers/client-bundle.mjs` 直接从源码模块组装测试辅助器，并运行 `pnpm build:client`

## 3. 全量 `checkedFiles` 100% `--strictNullChecks` 覆盖（AC3）

- [x] 3.1 在 `tests/checks/gates/static-shapes.test.mjs` 先写红灯断言：`STRICT_FILES` 完整覆盖 `checkedFiles(ROOT)` 全部模块
- [x] 3.2 修复剩余 11 个源码模块的可空解引用与 JSDoc 类型标注，在 `checks/gates/static-shapes.mjs` 将 `STRICT_FILES` 扩展为 `checkedFiles(repoRoot())`，刷新 `checks/test/suite-census.json`
- [x] 3.3 提交包改动后运行 `node checks/release/profile-smoke.mjs --record-surface`、`pnpm export-dist` 与 `pnpm test:mutants --record-baseline`，并实跑全量 `pnpm verify`、`pnpm test:spec`、`pnpm test:checks` 与 `dom-replay.mjs`

## 4. Sighting

- [x] 4.1 Real entry: 运行 `pnpm build:client`、`node probes/e2e/dom-replay.mjs`、`node checks/release/profile-smoke.mjs --record-surface`、`pnpm export-dist` 与完整 `pnpm verify`
- [x] 4.2 Falsifier: 构造含多行 `import {\n  ...\n}` 的模块图交由 `buildClient` 编译确认成功执行；构造含未收窄 `string | null` 解引用的模块交由 `checkStaticShapes` 确认报 `TS18047` 红灯

## Delivery Record

- 外部行为: `tools/build/client.mjs` 使用固定工作区中的 `rolldown` AST 打包器编译 `packages/bizsim-pack/src/client/index.mjs` 至独立目录 `packages/bizsim-pack/client/client.js`（原生支持多行 ESM 语法与跨文件局部变量隔离，严禁 `src/client/**` 混入 tarball）；`registration.mjs` 在客户端插件 Fiber dispose 时重置 `store` 与 `settings` 缓存；`createClient` 与打包产物仅导出 `{ apply, inject }`；`checks/gates/static-shapes.mjs` 对 100% `checkedFiles`（全部 115 个源码模块）强制执行 `--strictNullChecks`。
- 影响面: `tools/build/client.mjs`, `tools/README.md`, `packages/bizsim-pack/client/client.js`, `packages/bizsim-pack/package.json`, `packages/bizsim-pack/scripts/bsim/`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/host/receipts.mjs`, `packages/bizsim-pack/src/lib/`, `checks/gates/docs-links.mjs`, `checks/gates/document-only.mjs`, `checks/gates/pack.mjs`, `checks/gates/static-shapes.mjs`, `checks/release/artifact.mjs`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `checks/test/run.mjs`, `checks/test/suite-census.json`, `_dist/安装手册.md`, `probes/e2e/dom-replay.mjs`, `docs/architecture/cockpit.md`, `docs/architecture/data-and-storage.md`, `tests/README.md`, `tests/helpers/client-bundle.mjs`, `tests/contracts/`, `tests/lib/case/pack-id.spec.mjs`, `tests/checks/`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `node probes/e2e/dom-replay.mjs --locale zh --out runtime/e2e/dom/replay-zh.png`, `node checks/release/profile-smoke.mjs --record-surface`, `pnpm test:spec`, `pnpm test:checks`, `pnpm verify`
- 证据坐标: `tests/contracts/client-modules.spec.mjs` :: `client.js is the fresh rolldown AST build of the module graph and compiles multiline ESM syntax`; `tests/contracts/cockpit-client.spec.mjs` :: `disposing the client plugin fiber resets store and settings caches`; `tests/checks/gates/static-shapes.test.mjs` :: `strictFiles check covers all checkedFiles and catches unguarded nullable dereferences`; `tests/checks/gates/repo-gates.test.mjs` :: `docs-links skips a main-spec requirement superseded by an active MODIFIED or REMOVED delta while still checking the delta and sibling requirements`
- 先红检查: 在重写构建器、补齐 dispose 与收窄导出及修复空值前，新测分别在多行 ESM 语法编译、Fiber dispose 后残留缓存及 `STRICT_FILES` 仅 21/115 模块时报红，落修后全部转绿。
- 未执行的检查: `probes/e2e/session.mjs`（需真模型密钥）

## Deviation Register

- none
