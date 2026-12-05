# Design

## Context

- Current owners: `tools/dev/lib/dev-instance.mjs` 已提供隔离 `DSH_HOME` 校验、`runtime/gui.state` 解析、沙箱安全端口归因与 `lsof` `session.lock` 持锁扫描；`packages/bizsim-pack/src/host/trace-log.mjs` 已将 `bizsim:*` 与 Cordis 全局 `warn`/`error` 脱敏持久化到 `$DSH_HOME/logs/bizsim-host.jsonl`；`probes/analyze/` 是本仓只读分析 `show` 面。
- Touched plane: repository read-only diagnostic probe & policy tests (`deterministic software plane`, `skip_specs: true`, zero changes to `packages/bizsim-pack/` or `vendor/dsh/`).
- Checked rejected: `R-001`, `R-002`, `R-003`, `R-005`, `R-040`, `R-051`, `R-055`

## Goals / Non-Goals

- Goals:
  1. 在 `probes/analyze/` 新增纯只读快照探针（`pnpm probe:dev-incident`），一步聚合 `runtime/gui.state`、已登记与幽灵进程、`sessions/**/session.lock` 持锁/冲突、最近会话与最近时间窗内的 `runtime/gui.log` / `startup-*.log` / `bizsim-host.jsonl` 告警。
  2. 直接复用 `tools/dev/lib/dev-instance.mjs`，不重复实现 `lsof`/`ps`/`gui.state` 解析；遵循 `docs/engineering/surfaces.md`（`show` 面默认只读退出 `0`，仅 `--strict` 且存在 findings 时退出 `1`）。
  3. 严格执行隔离与脱敏：拒绝 global DSH home（退出 `2`）、绝不扫描 port `3080`、对 URL `?token=`、`Bearer`、`sk-*`、`*_API_KEY`、`*_TOKEN` 与敏感字段全量脱敏，在缺 `lsof` 时显式声明 `degraded: true`。
- Non-Goals:
  - 不落地层 B（dev-only 浏览器黑匣子 overlay），避免引入 `R-040`（`MutationObserver` / `document.title`）或 `P6` 复合运行偏差。
  - 不修改 `packages/bizsim-pack/`、`vendor/dsh/`、`runtime/` 既有槽位结构（`R-055`）。

## Decisions

1. **只先落地层 A（纯只读 `probes/analyze/` 探针）**：
   - 经代码核查，`packages/bizsim-pack/src/host/trace-log.mjs` 已将全部 Cordis `warn`/`error`（不止 `bizsim:*`）写入 `bizsim-host.jsonl`；绝大多数 dev Tab 事故（包括 `session/writer-held` 根因与请求错误）均可在不挂载浏览器 overlay 的前提下通过进程/锁/日志探针一次还原，零污染且零维护负担。
2. **跨面复用 `tools/dev/lib/dev-instance.mjs`**：
   - `docs/engineering/surfaces.md` 与 `tests/checks/gates/dependency-direction.test.mjs` 允许 `probes/` 导入 `tools/` 的共享库（仅禁止导入 `checks/gates/index.mjs`、`checks/verify/*` 或测试套件）。复用 `dev-instance.mjs` 保证 `gui.sh` 与 `probe:dev-incident` 对单实例与幽灵锁的口径完全一致。
3. **脱敏与只读降级契约**：
   - 对所有输出文本与 JSON 字段（含 `recordedGui.url`、日志尾窗、`bizsim-host.jsonl` 事件载荷）执行统一脱敏函数；不对目标 `DSH_HOME` 执行任何 `mkdir`/`write` 操作，空目录或缺失日志文件均平滑返回。

## Alternatives

- **同时落地层 B（`tools/dev/overlays/` dev-only 浏览器黑匣子）**：会引入前端打包/Cordis 客户端挂载与 `R-040` / `P6` 边界复杂度，当前层 A + `bizsim-host.jsonl` 已能覆盖核心痛点，保留未来按需再立卡的自由度。
- **在 `probes/analyze/` 中重写一份独立的 `lsof`/`gui.state` 解析器**：会产生两套易漂移的解析逻辑（尤其 bash `printf '%q'` 反转义与沙箱 `ps` 回退），故直接导入 `tools/dev/lib/dev-instance.mjs`。
- Promote to openspec/rejected/: no (existing R-001, R-002, R-003, R-005, R-040, R-051, and R-055 already govern these boundaries)

## Risks / Trade-offs

- **Risk**: 探针新增 `--home` 或默认路径字符串若不慎写死未注册 `runtime/` 路径或 global home 字面量，会触发 `hygiene` 或 `dev-isolation` 门禁。
  - **Mitigation**: 仅使用已注册槽位（`runtime/harness-home`、`runtime/gui.state`、`runtime/gui.log`），并通过 `path.join(os.homedir(), '.dsh')` 动态构造禁止目标，运行 `pnpm verify:fast` 全量校验。

## Migration Plan

none
