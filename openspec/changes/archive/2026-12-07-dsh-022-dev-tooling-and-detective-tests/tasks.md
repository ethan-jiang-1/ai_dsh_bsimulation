# Tasks

## 1. Dev Inspector Overlay (`tools/dev/`)

- [x] 1.1 Add `--inspector` flag test in `tests/checks/dev/` asserting `gui.sh --inspector` checks and forwards `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` via `--patch` (fail-loud if missing, off by default).
- [x] 1.2 Implement `--inspector` support in `tools/dev/gui.sh` (dev-only `--patch`, `--check` / `--json` reporting, usage help).

## 2. Whole-Client 0.2.2 Upgrades (`tests/contracts/`)

- [x] 2.1 Add 8-locale `SHIPPED_LOCALE_IDS` chrome-purification sweep, closed-world slot occupancy snapshot, `TestClientOptions.access` (`staticAccessPlugin`) denied-access case, and deterministic `fast-check` Cockpit state-machine property test in `tests/contracts/dsh-whole-client.vitest.ts`.
- [x] 2.2 Run `pnpm test:client:whole` and confirm all cases pass with zero unmatched RPCs and clean dispose.

## 3. Host Pipeline, Wire-Fault Recovery & Replay Upgrades (`tests/lib/host/`, `tests/helpers/`, `tests/evidence/`)

- [x] 3.1 Upgrade `tests/lib/host/dsh-agent-loop-host.spec.mjs` with `@deepseek-ai/dsh-tool-testkit` direct pipeline tests, KV-Cache `expectPrefixExtension` guard, and dual-mount-order (`host-first` / `loop-first`) `shutdown-drain` persistence check.
- [x] 3.2 Add `tests/evidence/llm-fault-recovery.e2e.mjs` using `@deepseek-ai/dsh-llm-mock-server` (`partial_disconnect`, `rate_limit`, `server_error`, `empty`, `success` + non-retryable `auth_error`) against real `dsh` and verify persisted `llm/retry` + `llm/retry-started` attribution.
- [x] 3.3 Upgrade `tests/helpers/snapshot-replay.mjs` to use atomic `dsh --port 0` allocation (removing `freePort()` TOCTOU) and wire `childFiles` + `overrideFile` + `onPromptSent`, and add `tests/evidence/replay-hang-interrupt.e2e.mjs` proving deterministic zero-sleep mid-turn interrupt via `{ kind: 'hang', readyFile }`.

## 4. Browser Probe Hardening & Model Tool-Parity (`probes/e2e/`, `tests/contracts/`)

- [x] 4.1 Upgrade `probes/e2e/dom-replay.mjs` with `document.elementFromPoint` top-layer occlusion probe (`evaluateOcclusionChecks` + `zeroControlOcclusion` at 390px and 1280px); run `pnpm test:page`.
- [x] 4.2 Upgrade `probes/e2e/{report,dsh-page,page-replay,journey,session}.mjs` console tripwires to catch `web boot: warning` (`isBootWarning`) and print structured `failureTimeline`; cover with `tests/checks/e2e/probe-report.test.mjs` and `tests/checks/e2e/dom-replay-geometry.test.mjs`.
- [x] 4.3 Add `tests/contracts/tool-parity.spec.mjs` locking exact model-visible `toolSet` closed sets across `lead`, `analyst`, `critic`, `panelist`, and `validator`.

## 5. Sighting, Docs Sync & Verification

- [x] 5.1 Update `docs/engineering/testing.md`, `docs/engineering/dev-environment.md`, and `tests/contracts/README.md` to reflect new tooling/suites.
- [x] 5.2 Refresh `pnpm test:census` and verify `pnpm verify:fast`, `pnpm test`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm openspec:check`.
- [x] 5.3 Real entry & falsifier verification recorded in Delivery Record.

## Delivery Record

- 外部行为: 无发包产品行为变更（变更 1/2 仅升级仓库开发工具、测试与浏览器探针；`packages/bizsim-pack/**` 与 `vendor/dsh/**` 均零修改）
- 影响面: `tools/dev/gui.sh`, `tests/checks/dev/gui-permission-mode.test.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/tool-parity.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/helpers/snapshot-replay.mjs`, `tests/evidence/llm-fault-recovery.e2e.mjs`, `tests/evidence/replay-hang-interrupt.e2e.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/report.mjs`, `probes/e2e/dsh-page.mjs`, `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/session.mjs`, `tests/checks/e2e/probe-report.test.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `checks/test/suite-census.json`, `docs/engineering/testing.md`, `docs/engineering/dev-environment.md`, `tests/contracts/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: dev-launcher overlay wiring / client whole-assembly slot & locale drift / async UI state races / host tool-pipeline & KV-cache prefix drift / real HTTP-SSE wire fault recovery / replay port race & hang-interrupt synchronization / real-DOM occlusion & console boot warnings / model tool-set drift
- 选层理由: 纯逻辑与 DSH 进程内管道/全端组装放 `spec` 与 `dsh-whole-client.vitest.ts`（毫秒/秒级无 Chrome），真实 `dsh` HTTP/SSE 断流与半空中断放 `.e2e.mjs`（spec 车道不拉起真实 `dsh` 进程），真实 DOM 遮挡与 390px 几何放 `probes/e2e/dom-replay.mjs`（jsdom 无真实布局引擎）
- 台阶: 2-5
- 实际跑了什么: `pnpm test:client:whole`（27/27 PASS, 14.98s）、`node --import ./checks/test/preload.mjs --test tests/lib/host/dsh-agent-loop-host.spec.mjs`（10/10 PASS）、`node --import ./checks/test/preload.mjs --test tests/evidence/llm-fault-recovery.e2e.mjs tests/evidence/replay-hang-interrupt.e2e.mjs tests/evidence/recorded-turn-replay.e2e.mjs`（5/5 PASS）、`pnpm test:page`（real Chrome `dom-replay` PASS, narrow390 `occlusionSamplesCount=7` + wide1280 `occlusionSamplesCount=21`）、`pnpm test:census`（251 suites）、`pnpm verify:fast`（21/21 PASS）、`pnpm openspec:check`（PASS）、`pnpm test`（251 files, 2436/2436 PASS in 86.9s）
- 证据坐标: `tests/checks/dev/gui-permission-mode.test.mjs` (`--inspector` 2 cases), `tests/contracts/dsh-whole-client.vitest.ts` (8-locale `SHIPPED_LOCALE_IDS`, closed-world slot occupancy, `TestClientOptions.access`, `fast-check` state machine), `tests/lib/host/dsh-agent-loop-host.spec.mjs` (`dsh-tool-testkit`, `expectPrefixExtension`, dual-order `shutdown-drain`), `tests/evidence/llm-fault-recovery.e2e.mjs` (`dsh-llm-mock-server` 5-attempt recovery + non-retryable `auth_error`), `tests/evidence/replay-hang-interrupt.e2e.mjs` (`hang` + `readyFile` + `session/cancel`), `probes/e2e/dom-replay.mjs` (`evaluateOcclusionChecks` + `zeroControlOcclusion`), `tests/checks/e2e/{probe-report,dom-replay-geometry}.test.mjs`, `tests/contracts/tool-parity.spec.mjs`
- 先红检查: `gui.sh --inspector` 缺失 `BSIM_INSPECTOR_PATCH` 路径返回非零退出与缺失诊断；`llm-fault-recovery.e2e.mjs` 初跑因 `maxDelayMs: 50 < Retry-After 1000ms` 在第 2 次拦截失败并暴露 `snapshot-replay.mjs` 误取首条 `assistant/attempt` 的真实缺陷，修复后全 5 跳绿；`dsh-whole-client.vitest.ts` 槽位闭集真实拦截 `conversation.input.dock`/`sidebar.panellist` 期望漂移；`checkToolParity` 与 `evaluateOcclusionChecks` 均内置负例测试（注入 `@deepseek-ai/dsh-tool-office`/`tool-bash` 与遮挡 `div.sticky-overlay` 均红）
- 未执行的检查: `pnpm verify`（含 `pack-artifact`/`pack-install`）与 `pnpm test:mutants` 留待变更 2（触碰 `packages/bizsim-pack/**`）收口时全量执行

## Deviation Register

- minor: `llm-fault-recovery.e2e.mjs` 故障序列使用 DSH `llm-retry` 默认可重试全 4 故障类（`partial_disconnect`, `rate_limit`, `server_error`, `empty` -> `success`）外加独立用例验证不可重试 `auth_error` 首次即失败，而非将非重试类 `malformed_json` 混入同一重试序列；另在 `snapshot-replay.mjs` 顺手修复 `events.findLast` 优先取最终 `assistant/message` 而非首条失败 `assistant/attempt` 的解析漏洞。
