# Proposal: dev-live-incident-probe

## Why

开发者在编码对话窗口与 `pnpm dev:gui` 启动的运行态浏览器 Tab 之间切换排查故障（如 `session/writer-held`、幽灵 `dsh` 进程占锁、启动失败或 host `warn`/`error`）时，目前需要手工拼凑 `runtime/gui.state`、`lsof`、`runtime/gui.log`、`startup-*.log` 与 `bizsim-host.jsonl` 多处信息才能还原现场，缺少一条零侵入、1 秒汇总的只读诊断入口。

## 可观察断言

- 入口: `pnpm probe:dev-incident`（支持 `--json`、`--strict`、`--home`、`--state`、`--gui-log`、`--window-min`、`--tail`、`--help`）
- 看到: 只读命令在 1 秒内汇总隔离 `DSH_HOME` 下的 `runtime/gui.state` 账本对照、幽灵进程、活跃 `sessions/**/session.lock` 持锁与冲突状态、最近会话以及脱敏后的 `runtime/gui.log` / `startup-*.log` / `bizsim-host.jsonl` 告警窗口；缺少 `lsof` 时显式标记 `degraded: true` 而不谎报无锁；对空 home 不写任何文件
- 反例: 若移除了 `GUI_URL` token/密钥脱敏或缺失 `lsof` 时的显式降级标记，或允许扫描 global DSH home，`tests/checks/analyze/` 新增策略单测必须红灯

## What Changes

- 在 `probes/analyze/` 新增只读现场快照探针（`show` 面），通过 `package.json` 暴露为 `pnpm probe:dev-incident`：
  - 直接复用 `tools/dev/lib/dev-instance.mjs` 的 `assertIsolatedHome`、`parseGuiState` 与 `inspectHomeLocksAndProcesses`（遵循 `docs/engineering/surfaces.md` 与依赖方向规则）；
  - 汇总最近活跃会话（`<home>/sessions/<bucket>/<sessionId>/`）、`runtime/gui.log`、`startup-*.log` 与 `bizsim-host.jsonl` 时间窗告警并全量脱敏（`?token=`、`Bearer`、`sk-*`、`*_API_KEY`、`*_TOKEN`、敏感字段）；
  - 默认只读退出码 `0`（仅 `--strict` 在存在 `findings` 时返回 `1`，非法参数或 global DSH home 返回 `2`）。
- 在 `tests/checks/analyze/` 新增对应策略与 CLI 单测，并同步更新 `package.json`、`probes/analyze/README.md`、`probes/README.md`、`docs/engineering/dev-environment.md`、`AGENTS.md`、`tests/checks/README.md` 与 `checks/test/suite-census.json`。
- 明确不做：不实施层 B（浏览器黑匣子 overlay），不修改 `packages/bizsim-pack/` 或 `vendor/dsh/` 任何文件，不新增未注册 `runtime/<slot>`，不写入或修改 `DSH_HOME` / `runtime/gui.state` / global DSH home / port 3080。

## Capabilities

### New Capabilities

- none: read-only developer diagnostic probe under `probes/analyze/` and policy tests only (`skip_specs: true`)

### Modified Capabilities

- none: no shipped `packages/bizsim-pack/` behavior changes (`skip_specs: true`)

## Impact

- Owner files: `probes/analyze/`, `package.json`, `tests/checks/analyze/`, `probes/analyze/README.md`, `probes/README.md`, `docs/engineering/dev-environment.md`, `AGENTS.md`, `tests/checks/README.md`, `checks/test/suite-census.json`
- Compatibility: 纯新增只读 `show` 面探针，保持 `runtime/gui.state` 与 `runtime/harness-home` 槽位不变（`R-055`），零影响产品运行态。
- Acceptance: `tests/checks/analyze/` 新增单测、`pnpm test:checks`、`tests/contracts/checks-layout.spec.mjs`、`tests/contracts/doc-contract.spec.mjs` 与 `pnpm verify:fast` 全部通过。

## Decomposition

- source_issue: `2026-12-05-dev-tab-live-incident-probe`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: single cohesive Layer-A read-only diagnostic probe reusing `tools/dev/lib/dev-instance.mjs`, plus docs and policy tests.
- not_split_because: one self-contained `probes/analyze/` entry with its CLI contract, docs, and policy tests.
- landing_order: 1/1 (depends on archived `dev-single-instance-and-lock-contention` for `tools/dev/lib/dev-instance.mjs`)

## Change Focus

- primary owner: `probes/analyze/`
- seam: config
- bounded question: how can a developer or agent reconstruct a live dev GUI / `session.lock` / host-log incident in one read-only command under strict dual-home isolation and token redaction without modifying `packages/bizsim-pack/` or introducing browser overlays?
- adjacent contracts: `tools/dev/lib/dev-instance.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`, `docs/engineering/surfaces.md`, `docs/engineering/dev-environment.md`
- evidence seam: `tests/checks/analyze/` (unit & CLI tests with temp `DSH_HOME`, ghost lock holder, sensitive logs, and missing `lsof` degradation) + live `pnpm probe:dev-incident`
- not in scope: Layer B browser overlay, `packages/bizsim-pack/`, `vendor/dsh/`, `checks/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/analyze/`
- discovery entry: `probes/analyze/README.md`
- earliest capture layer: `tests/checks/analyze/`
