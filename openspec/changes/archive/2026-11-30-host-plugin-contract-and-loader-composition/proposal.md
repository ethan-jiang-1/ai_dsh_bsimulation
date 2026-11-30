# Proposal: 2026-11-30-host-plugin-contract-and-loader-composition

## Why

`packages/bizsim-pack/src/index.js` 是 `cordis.patch.yml` 里 `bizsim-hitl-answerer` 行的插件，但它只导出 `apply` + `sessionDirectoryOf`：没有 `name`、没有 `Config`、没有导出守卫测试。DSH 的 function-plugin 契约要求具名导出 `name` / `inject` / `Config` / `apply` 且无 default export（`vendor/dsh/packages/AGENTS.md`）。

后果是可验证的：cordis 的 `resolveConfig` 在插件没有 `Config` 时原样放行任何配置（`vendor/dsh/vendor/cordis/src/fiber.ts` `if (!runtime.Config) return config`），所以 `cordis.patch.yml` 里把 `directoryName` 拼成 `directoryNam`、或把 `enabled` 写成字符串，都会静默到达一个会忽略它的消费者——DSH 的 "Misconfiguration fails loud" 在这里没有落地。同时 host 半的行为只在手搭 `ctx.plugin(bizsimHost, …)` 下被验证过，而行 `name: 'dsh-bizsim-pack'`、`exports['.']` 映射、真 Loader 的组合语义从没被走过（DSH 原文："Hand-built `ctx.plugin(...)` suites are insufficient"）。源卡：`_backlog/issues/2026-11-30-dsh-test-doctrine-internalization.md`（G2/G3）。

## 可观察断言

- 入口: `pnpm test`（`tests/contracts/host-exports.spec.mjs`、`tests/contracts/dsh-loader-composition.spec.mjs`）；真实使用时是 `dsh --profile bizsim` 加载 `cordis.patch.yml` 的 `bizsim-hitl-answerer` 行。
- 看到: host 模块具名导出 `name`/`Config`/`apply` 且无 default；`Loader.prototype.unwrapExports` 原样返回该 namespace；真 Loader 从 `cordis.yml` 载入包行后，`defaultWorkspace.directoryName` 决定 bootstrap 注册的叶目录、`hostLog.logDir` 决定落盘路径；行配置写错类型或拼错键时 Loader 在加载期报错并不执行 `apply`。
- 反例: 在 `src/index.js` 加 `export default apply` → `host-exports.spec.mjs` 红（`unwrapExports` 塌缩、`Config` 丢失）；把 `credentials.enabled` 写成 `'no'` → 组合测试红（期望 `$.credentials.enabled expected boolean`）；删掉 `Config` 的未知键检查 → 拼错键负控红。

## What Changes

- `packages/bizsim-pack/src/index.js`：增 `export const name = 'bizsim-host'` 与 `export const Config`（standard-schema 谓词，cordis `resolveConfig` 直接消费；未知键、错类型、非法叶名、非正整数 `maxBytes` 逐条报 issue）；`inject` 仍不声明并在 JSDoc 写明原因（依赖全为可选，走 `ctx.inject` / `ctx.get`）。
- `tests/contracts/host-exports.spec.mjs`：host 导出守卫（`'default' in` 为假、`unwrapExports` round-trip、`name`/`Config`/`apply` 形状、谓词的正负例）。
- `tests/contracts/dsh-loader-composition.spec.mjs`：进程内真 Loader 组合——白名单 `loader.internal.import` + `cordis:include` 读临时 `cordis.yml`，断言 Config 两脸（注册的 workspace 叶目录、durable `bizsim-host.jsonl`）与两类错配置在加载期失败。
- `openspec/specs/host-boundary`（delta）：三条需求——行配置在加载期失败、配置到达消费者、导出面在 `unwrapExports` 下存活。
- `docs/reference/spec-trace.md` 增对应行；`tests/contracts/README.md` 登记两个新套件；`docs/engineering/testing.md` 的台阶 1/4 行把 `缺口:` 换成真实资产。
- 明确不做：不改 `apply` 的行为语义（钩子内容、日志格式、路由集合）；不声明 `inject`；不引入 `@deepseek-ai/schemastery` 依赖；不把 White-box 的 `host-apply.spec.mjs` 假 ctx 测试删掉（它是行为单测，保留）；不动 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `host-boundary`: 新增两条需求（行配置在加载期失败并到达消费者；导出面在 `unwrapExports` 下存活），承载 `bizsim-hitl-answerer` 行从"手搭 ctx 能跑"升级为"真 Loader 组合下可验证、错配可见"。

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`, `tests/contracts/host-exports.spec.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/contracts/README.md`, `openspec/specs/host-boundary/spec.md`, `docs/reference/spec-trace.md`, `docs/engineering/testing.md`, `checks/test/suite-census.json`
- Compatibility: `Config` 只接受现有 `cordis.patch.yml` 与测试已在用的键（`hostLog` / `credentials` / `defaultWorkspace` 及其已文档化叶子）；未知键从此报错，这是有意的行为收紧。`apply(ctx)` 的默认参数保持可用，因此不声明 `Config` 的旧调用点（若有）仍工作。
- Acceptance: 两个新套件先红后绿；真 Loader 组合的两个正向断言与两个负向断言；`pnpm verify` + `pnpm test` 绿；`spec-trace` 行与 delta 需求一一对应。

## Decomposition

- source_issue: `2026-11-30-dsh-test-doctrine-internalization`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: three independent landing boundaries — A is docs/contract only; B changes host-boundary product behavior (a config schema that now rejects bad rows) and needs its own delta + review; C is a test asset + driver
- not_split_because: B's export guard, Loader composition, and config schema all prove the same one contract — the row's declared shape and its effect
- landing_order: A → B → C

## Change Focus

- primary owner: `packages/bizsim-pack/src/index.js`
- seam: config
- bounded question: 如何让 `bizsim-hitl-answerer` 行在真 Loader 下的配置错误可见、且其配置确实到达消费者，而不是靠手搭 ctx 与静默 `?? default`？
- adjacent contracts: `packages/bizsim-pack/cordis.patch.yml`（行与 `defaultWorkspace.directoryName`）、`src/host/default-workspace.mjs`（叶名消费）、`src/host/trace-log.mjs`（logDir 消费）、`openspec/specs/host-boundary/spec.md`（既有需求文本）
- evidence seam: `tests/contracts/host-exports.spec.mjs`、`tests/contracts/dsh-loader-composition.spec.mjs`
- not in scope: `apply` 的钩子行为与日志格式、`inject` 声明、schemastery 依赖、`pack-install` 的 tarball 面（已存在）、模型回合（C）
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `openspec/specs/host-boundary/spec.md`
- discovery entry: `AGENTS.md` → distribution/host-boundary；`packages/bizsim-pack/README.md` "Configure"
- earliest capture layer: `pnpm test` 的 `tests/contracts/dsh-loader-composition.spec.mjs`（进程内真 Loader，毫秒级）
