# Design

## Context

`cordis.patch.yml` 插入一行 `bizsim-hitl-answerer`（`name: 'dsh-bizsim-pack'`），Loader 通过 `exports['.']` 拿到 `packages/bizsim-pack/src/index.js` 的 namespace，再经 `unwrapExports` 解析插件。cordis 的 `resolveConfig` 只在该插件声明了 `Config` 时才调用 `Config['~standard'].validate`，否则原样返回 YAML 的 `config:` 块——所以今天是"任何拼写都放行"。DSH 侧的同款接线（`tool-todo`）用 `@deepseek-ai/schemastery` 的 `z.object({...})`，并在 Loader 组合测试里断言错类型在加载期失败。

## Goals / Non-Goals

**Goals.** 行配置的错类型、未知键、非法叶名在 Loader 加载期失败；配置确实到达两个消费者（bootstrap 的叶目录、host 日志目录）；导出面在 `unwrapExports` 下存活并有守卫。

**Non-Goals.** 不改 `apply` 的钩子行为；不声明 `inject`；不引入新依赖；不改 tarball/`pack-install` 面。

## Decisions

**D1. `Config` 用 standard-schema 对象手写，而不是引入 schemastery。**
cordis 只消费 `Config['~standard'].validate(value)`（`vendor/dsh/vendor/cordis/src/fiber.ts`），该协议归 standard-schema 规范，不是 schemastery 私有 API。手写实现避免给发布包加一个运行时依赖、避免动 lockfile，并能对**未知键**报错——实测 schemastery 会把未知键原样保留（`validate({a:true, zz:1})` 返回 `{value:{a:true,zz:1}}`），恰是我们最想抓的拼写错误。代价：将来加叶子要同时改谓词与测试（已由 `host-exports.spec.mjs` 的谓词正负例覆盖）。

**D2. 校验是同步的，且只做类型/闭集校验，不做路径解析。**
cordis 明确拒绝异步 `validate`（`Async config validation is not supported`）。`directoryName` 只校验"单段目录名"形状，真正的解析与 fail-closed 仍归 `resolveDefaultWorkspaceDirName`（既有需求，不重复）。

**D3. `inject` 不声明，并在 JSDoc 写明。**
四个依赖（`webServer`、`workspaceRegistry`、`sessions`、`logger`）全为可选：headless 无 `webServer`、测试无 `workspaceRegistry`，声明 `inject` 会让这些组合直接不加载。`ctx.inject(...)` / `ctx.get(...)` 已是既有写法，`sessionDirectoryOf` 的注释也解释了为什么用 `ctx.get`。

**D4. 台阶四用"进程内真 Loader + 白名单 import"，与 DSH `tool-todo` 同构。**
`ctx.loader.internal.import` 白名单只放行 `dsh-bizsim-pack` 与测试自己的 services fixture；任何其它 specifier 立即抛错，于是这个测试同时钉住了"这行允许 import 的模块面"。子进程 smoke（`runLoaderSmoke`）不在这里重复：`pack-install` 已经在 tarball 形态覆盖启动，这里要的是毫秒级、可断言两个消费者内部状态的证据。

**D5. "两脸"选 bootstrap 叶目录与 durable 日志，不选 HTTP 路由。**
两者都是真实消费者且无网络：`defaultWorkspace.directoryName` → 注册的 workspace 路径 basename；`hostLog.logDir` → `bizsim-host.jsonl` 落点。路由需要 `webServer`，属于 Cockpit 契约的既有覆盖，不在本变更重复。

## Alternatives

- **引入 `@deepseek-ai/schemastery`。** 否决：加运行时依赖 + lockfile 变更 + 未知键静默通过；cordis 只读 standard-schema，手写 40 行即可，且能更严。
- **用 zod（已在 vendor 依赖图里）。** 否决：`packages/bizsim-pack` 是直发源码包，加任何第三方依赖都会成为消费者安装期成本；standard-schema 对象零依赖。
- **只做导出守卫，不做 Loader 组合。** 否决：导出守卫证明"命名面没被 default 吃掉"，证明不了"行配置到达消费者"；DSH 把两者分开正说明它们是两个失败类。
- **用 `runLoaderSmoke` 子进程做组合测试。** 否决：需要 built `lib/`（本包没有 lib，直发 src），且子进程无法断言 `ctx.get('__created')`；子进程面已由 `pack-install` 覆盖。

## Risks / Trade-offs

- **行为收紧**：未知键从"静默忽略"变成"加载失败"。现有 `cordis.patch.yml` 只用一个键（`defaultWorkspace.directoryName`），`host-apply.spec.mjs` 等调用点用的都是已声明键，已实跑验证。
- **谓词与消费者可能漂移**：谓词只校验形状，不校验语义（如 `documentsDir` 是否存在）。这是有意的：语义失败必须在使用时 fail-loud，而不是在加载期猜。
- **测试自带 services fixture**：fixture 是真实服务的替身，故本证据属"装配 + 配置到达"，不证明 DSH 真实 `workspaceRegistry` 的行为——那由 `tests/lib/host/host-default-workspace.spec.mjs` 的既有行为套件覆盖。

## Migration Plan

1. 先加 `host-exports.spec.mjs` 与 `dsh-loader-composition.spec.mjs`（红）。
2. 在 `src/index.js` 加 `name` / `Config`（绿）。
3. 更新 delta spec、`spec-trace` 行、`testing.md` 台阶表（把 1/4 的 `缺口:` 换成真实资产）、`tests/contracts/README.md`、census。
4. `pnpm verify` + `pnpm test` 绿后归档。

## Open Questions

none.
