# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/contracts/host-exports.spec.mjs`：host 导出守卫——`'default' in ns` 为假、`Loader.prototype.unwrapExports` round-trip、`name === 'bizsim-host'`、`Config['~standard'].validate` 可调用、`apply` 是函数；谓词正负例（空配置合法、错类型 `credentials.enabled`、未知键 `defaultWorkspac`、非法叶名 `../escape`、非字符串 `hostLog.logDir`）。
- [x] 1.2 `tests/contracts/dsh-loader-composition.spec.mjs`：进程内真 `Loader` + 白名单 `loader.internal.import` + `cordis:include` 读临时 `cordis.yml`；services fixture 提供 `workspaceRegistry`/`sessions`；断言 `defaultWorkspace.directoryName` 决定注册叶目录、`hostLog.logDir` 收到 durable `bizsim-host.jsonl` 行、错类型与未知键在加载期 reject 并带 `$.<path> expected <type>`。

## 2. 实现

- [x] 2.1 `packages/bizsim-pack/src/index.js`：`export const name = 'bizsim-host'`；`export const Config`（standard-schema 谓词，同步 validate；未知键、错类型、非法叶名、`maxBytes` 非正整数逐条 issue）；JSDoc 写明为何不声明 `inject`。
- [x] 2.2 本变更目录下的 specs/host-boundary/spec.md delta：三条需求（加载期失败、配置到达消费者、`unwrapExports` 存活）。
- [x] 2.3 `docs/reference/spec-trace.md` 增行；`tests/contracts/README.md` 登记两个套件；`docs/engineering/testing.md`, `docs/reference/spec-trace.md` 台阶 1 与 4 的 `缺口:` 换成真实资产；`pnpm test:census`。

## 3. 本变更自身过门

- [x] 3.1 填 Delivery Record（含 `失败类`/`选层理由`/`台阶`）并核销任务；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: `pnpm test` 的两个新套件；真实使用面是 `dsh --profile bizsim` 加载 `bizsim-hitl-answerer` 行（`pack-install` 门已覆盖启动，本变更覆盖装配与配置到达）。
- [x] 4.2 Falsifier: `src/index.js` 加 `export default apply` → 1.1 红；`credentials.enabled: 'no'` → 1.2 红；拼错 `defaultWorkspac` → 1.2 红；恢复全绿。

## Delivery Record

- 失败类: 行配置漂移（错类型/拼错键静默通过）；导出面塌缩（default export 丢弃 `Config`）；手搭 ctx 掩盖真 Loader 组合失败
- 选层理由: 进程内真 Loader 毫秒级即可看到装配与配置到达（50ms 级）；子进程 tarball 面由 `pack-install` 覆盖，成本更高且断言不到 `ctx` 内部状态；模型回合由 C 覆盖
- 台阶: 1 + 4（导出形态守卫 + REAL composition）
- 外部行为: `packages/bizsim-pack/src/index.js` 具名导出 `name`/`Config`/`apply` 且无 default；`bizsim-hitl-answerer` 行的错类型（`credentials.enabled: 'no'`）或拼错键（`defaultWorkspac`）在 Loader 加载期报错且不执行 `apply`；`defaultWorkspace.directoryName` 决定 bootstrap 注册的叶目录、`hostLog.logDir` 决定 `bizsim-host.jsonl` 落点；`docs/engineering/testing.md` 台阶 1 与 4 的 `缺口:` 换成真实资产
- 影响面: `packages/bizsim-pack/src/index.js`, `tests/contracts/host-exports.spec.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/contracts/README.md`, `tests/contracts/doc-structure.spec.mjs`, `openspec/changes/2026-11-30-host-plugin-contract-and-loader-composition/specs/host-boundary/spec.md`, `docs/engineering/testing.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/contracts/host-exports.spec.mjs tests/contracts/dsh-loader-composition.spec.mjs`（8/8）、`node --test tests/contracts/*.spec.mjs`（308/309，随后修正 README 计数与契约表）、`pnpm test`（220 files / 1946 cases，除 pack 记录漂移外全绿）、`node checks/verify/verify.mjs --skip-pack`（21 gates PASS）、`pnpm openspec:check`（PASS）、`pnpm test:census`（220 suites）
- 证据坐标: `tests/contracts/dsh-loader-composition.spec.mjs` 五条——真 Loader 从 `cordis.yml` 载入包行后叶目录与 durable 日志两脸、错类型 reject（`$.credentials.enabled expected boolean`）、未知键 reject（`defaultWorkspac`）、行入口与 `exports['.']` 一致性；`tests/contracts/host-exports.spec.mjs` 三条——无 default、`unwrapExports` round-trip、谓词四类负例
- 先红检查: 实现前 `node --test` 两套件 6 红 2 绿（导出守卫因无 `name`/`Config` 红；组合测试因 `ctx.set` 未 provide、`credentials.enabled: 'no'` 未被拒绝而红）；加 `Config` 与 fixture 修正后 8/8 绿
- 未执行的检查: `pack-install`（本变更不动 tarball 形态；门在 `pnpm verify` 全量内跑）；端到端模型回合（C 变更）；`pnpm test:mutants --record-baseline` 在落地后于干净树重录

## Deviation Register

- none: 范围与卡一致
