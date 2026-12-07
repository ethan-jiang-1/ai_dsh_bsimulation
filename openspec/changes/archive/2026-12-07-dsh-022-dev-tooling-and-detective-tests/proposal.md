# Proposal: dsh-022-dev-tooling-and-detective-tests

## Why

Upgrading `vendor/dsh` to `dsh-v0.2.2-rc.5` delivered prebuilt native observability and testing primitives (`inspector-profile` with `client-ui-stats`, `dsh-tool-testkit`, `dsh-llm-mock-server`, `dsh-llm-replay` `childFiles` / `replay.override.json` `hang` + `readyFile`, 8 built-in `LOCALE_IDS`, `TestClientOptions.access`, `fast-check`, and `web boot: warning` console tripwires). Auditing 138 recent E2E-escaped bugs (`BUG-480..BUG-617`) showed recurring blindspots in live dev observability, multi-locale / closed-slot upgrade leak detection, async UI state races, real HTTP/SSE stream-fault recovery, `freePort()` TOCTOU races, narrow-viewport occlusion, and model-visible tool-set drift.

## 可观察断言

- 入口: `pnpm dev:gui -- --inspector --check`、`pnpm test:client:whole`、`pnpm test`、`pnpm test:page`
- 看到: `gui.sh --inspector` 挂载 dev-only `inspector-profile` 叠加层；全 8 语 `LOCALE_IDS`、关键槽位闭集占位、`TestClientOptions.access` 与 `fast-check` 状态机属性测试全绿；`dsh-tool-testkit` / `dsh-llm-mock-server` / `replay.override.json` (`hang` + `readyFile`) / `tool-parity` / `dom-replay` `elementFromPoint` 遮挡检测全绿。
- 反例: 若移除 `gui.sh` 的 `--inspector` patch 透传、向 `dsh-whole-client` 注入未登记的新槽位占位者、令 `dsh-tool-testkit` 宿主钩子破坏前缀扩展、或用覆盖层挡住 popover，对应新测试立即变红。

## What Changes

- `tools/dev/gui.sh` 新增 dev-only `--inspector` 开关，透传 `--patch <vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml>`，并在 `tests/checks/dev/` 锁定行为。
- `tests/contracts/dsh-whole-client.vitest.ts` 接入 DSH 0.2.2 `LOCALE_IDS` 全 8 语净面检查、关键槽位闭集占位快照、`TestClientOptions.access` (`staticAccessPlugin`) 权限拒绝态、及基于 `fast-check` 的确定性 Cockpit 状态机乱序属性测试。
- `tests/lib/host/dsh-agent-loop-host.spec.mjs` 接入 `@deepseek-ai/dsh-tool-testkit`、`expectPrefixExtension` KV-Cache 前缀不变性守卫与双序挂载 `shutdown-drain`；新增 `tests/evidence/llm-fault-recovery.e2e.mjs` 接入 `@deepseek-ai/dsh-llm-mock-server` 验证真实 HTTP/SSE 断流恢复与 `bsim trace`/`probe:trajectory` 归因；升级 `tests/helpers/snapshot-replay.mjs` 改用 `dsh --port 0` 原子端口分配并支持 `childFiles` / `overrideFile` (`hang` + `readyFile`)，新增 `tests/evidence/replay-hang-interrupt.e2e.mjs`。
- 升级 `probes/e2e/dom-replay.mjs`（新增 `elementFromPoint` 顶层遮挡探针与 390px 极限内容压测）及 `probes/e2e/{dsh-page,page-replay,journey,session}.mjs`（补入 `web boot: warning` 绊线与失败时间轴摘要）；新增 `tests/contracts/tool-parity.spec.mjs` 锁定 5 角色真实 `toolSet` 闭集。
- 明确不做：不修改 `packages/bizsim-pack/**` 任何发包文件（客户端相对路由修复拆在变更 2/2）；不修改 `vendor/dsh`；不引入 Playwright 或任何新 npm 依赖；不把 Chrome 探针塞进 `pnpm test`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/dev/gui.sh`, `tests/checks/dev/`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/tool-parity.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/helpers/snapshot-replay.mjs`, `tests/evidence/{llm-fault-recovery,replay-hang-interrupt}.e2e.mjs`, `probes/e2e/{dom-replay,dsh-page,page-replay,journey,session}.mjs`, `checks/test/suite-census.json`, `docs/engineering/{testing,dev-environment}.md`
- Compatibility: Zero runtime/tarball surface change (`packages/bizsim-pack/**` untouched).
- Acceptance: `pnpm verify:fast`, `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-07-dsh-0-2-2-detective-tooling-and-routes`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: 变更 1 仅触达仓库维护工具、测试与探针（`skip_specs: true`，零发包改动）；变更 2 修改发包客户端路由并需重编 `client.js` 与刷新 `export-dist`/`mutants` 基线，按独立 OpenSpec 边界切分。
- not_split_because: 变更 1 内四项同属仓级 DSH 0.2.2 侦探测试与观测能力升级，共用同一验证与 `suite-census` 收口，不拆成文件级变更工厂（R-049）。
- landing_order: 1) dsh-022-dev-tooling-and-detective-tests -> 2) cockpit-relative-routes-and-proxy-guard

## Change Focus

- primary owner: `tools/dev/gui.sh`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/helpers/snapshot-replay.mjs`, `probes/e2e/dom-replay.mjs`
- seam: ui
- bounded question: How to adopt DSH v0.2.2-rc.5 prebuilt dev-observability, test-support, replay, and browser-probe primitives with zero new npm dependencies and zero shipped-pack changes?
- adjacent contracts: `CHARTER.md` §1/§11/§14, `docs/engineering/testing.md`, `openspec/rejected/repo.md`
- evidence seam: `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify`
- not in scope: `packages/bizsim-pack/**` runtime code (handled in change 2/2), Playwright installation, `vendor/dsh` edits
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/testing.md`
- discovery entry: `tests/README.md`
- earliest capture layer: `pnpm test:spec` / `pnpm test:client:whole` / `pnpm test:page`
