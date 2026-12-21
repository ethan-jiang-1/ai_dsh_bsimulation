# Design

## Context

- Plane: deterministic software plane（仅测试底座、verify 入口、治理文档与家族元数据，无生产行为变更）。
- Checked rejected: `R-018` (`openspec/rejected/agent.md`: forbids shadow allowlists in tests), `R-050` (`openspec/rejected/repo.md`: rejects brittle prose-regex gates; this change uses executable code fixtures instead of Markdown regex checks); `vendor/dsh` strictly read-only.
- Supersedes: none

## Goals / Non-Goals

- Goals:
  1. 零影子清单地从 `vendor/dsh` 真实源码与生成的 `typert.remote-client.d.ts` 自动发现客户端服务与 `remote.*` 命名空间，校验 `src/client/` 的 `ctx.get('<svc>')`、`inject` 与 whole-client 测试的 fake service 提供/查询分支。
  2. 用固定种子的 `fast-check`（复用 `vendor/dsh` 依赖）对运行态核心状态序列注入真实故障动作，验证派生视图一致、拒绝零副作用与陈旧证据不可发布。
  3. 提供可执行 `assertGuardContract` 夹具并在 `tests/hitl/guard-contract.spec.ts` 中覆盖 4 个真实生产守卫与 fail-open 负向对照。
  4. 将 `test:checks` 并入 `verify:closeout`，同步更新工程文档、缺陷方法论与 3 个 `round3-*` 缺陷家族元数据。
- Non-Goals:
  - 不新增仓库顶层目录，不引入新 npm 依赖，不修改生产源码或 `vendor/dsh`。
  - 不新增常设 owner-pair 登记表 gate 或手工逐 guard mutant。

## Decisions

1. **真实 `vendor/dsh` 客户端服务 AST 发现**
   - 扫描 `vendor/dsh/packages/` 全树下所有 `/src/client/` 非测试 `.ts`/`.tsx` 文件（排除 `node_modules`/隐藏目录/`tests/`/`__tests__/`）：收集 `<expr>.provide('<name>', ...)`、`super(ctx, '<name>', ...)` 以及 `declare module '@deepseek-ai/cordis' { interface Context { ... } }` 的属性名。
   - 扫描 `vendor/dsh/packages/**/lib/typert.remote-client.d.ts` 中 `interface TypertRemoteNamespaceMap` 的键，统一注册为 `remote.<ns>`。
   - 拒绝在测试中手抄 allowlist；断言集合包含真实使用的客户端服务与基础服务，且不包含 `inputActions`、`sessionController` 与 `typertGateway`。
2. **故障注入 `fast-check` PBT**
   - 经 `createRequire(path.join(ROOT, 'vendor/dsh/package.json'))('fast-check')` 加载，固定 `seed: 20261221`、`numRuns: 20`，每条序列长度 4–10 步。
   - 使用显式模型跟踪 `staleSinceRerun`、`markerCorrupt`、`researchApproved`、`blocked`、`nextSeq`、`lastReceiptSeq`（并从盘上读取 `marker.invalidated_at`），每步校验 `assertDerivedViewsAgree(runDir)` 并确保 `process.env.DSH_HOME` 在内外 `finally` 均安全恢复。
3. **可执行 Guard Contract Harness**
   - `tests/helpers/guard-contract.ts` 导出 `assertGuardContract(spec)`，强制运行 6 个标准格（`missing`, `malformed`, `staleIdentity`, `freshIdentity`, `sameAndCrossSession`, `retryAfterFailure`），可选 `symlink` / `unreadable`；每格支持 `setup` / `act` / `assert` / `snapshot`（拒绝不变性断言）与 `cleanup`。
   - `tests/hitl/guard-contract.spec.ts` 接入 `answersWriteDecision`、`webEgressDecision`、`checkAgentPack`、`presentEvidenceInvalidation`，并附带一个对 fail-open 守卫必然抛错的负向对照测试。
4. **Closeout 与文档卫生**
   - `verify:closeout` 追加 `&& pnpm test:checks`，并在 `verify-entry.test.ts` 中加断言防回退。
   - `probes/analyze/defect-families.json` 登记 `round3-shell-guard-bash-semantics`、`round3-untrusted-parser-bounds`、`round3-case-truth-hardening`，与 46 张 Round 3 归档 bug 的 `family:` 完全对齐。

## Alternatives

- 用 `openspec:check` 正则检 Guard Decision Table Markdown：易退化为填表合规且违背 `R-050`，改为可执行 `tests/helpers/guard-contract.ts`。
- 在 `tests/contracts/dsh-client-contracts.spec.ts` 手写服务名常量数组：会成为第二事实源并随 DSH 升级漂移，改为 AST 扫描真实 `vendor/dsh`。
- Promote to openspec/rejected/: no (test/tooling hardening only, no new forbidden route)

## Risks / Trade-offs

- AST 扫描 `vendor/dsh` 限定在 `/src/client/` 非测试源文件与 `lib/typert.remote-client.d.ts`，避免把 host 侧服务混入客户端白名单并保持 `test:spec` 秒级耗时。
- 故障注入 `fast-check` 控制 `numRuns: 20` 与序列长度上限，保证单测确定且 `< 3s`（如涉及 `rerun` 文件 I/O 过多，适当精简初始 seed 复用）。

## Migration Plan

none
