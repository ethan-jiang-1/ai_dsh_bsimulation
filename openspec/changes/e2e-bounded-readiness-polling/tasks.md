# Tasks

## 1. Bounded readiness polling & doc budget

- [x] 1.1 Export `WaitForConditionOptions<T>` and `waitForCondition<T>` from `probes/e2e/cdp-harness.ts` and cap `navigate()` preview settle at `100ms` with rationale comment.
- [x] 1.2 Replace blind sleeps in `probes/e2e/session.ts`, `probes/e2e/page-replay.ts`, and `probes/e2e/cockpit-shot.ts` with `waitForCondition`, and remove all 7 embedded TS type annotations inside `cockpit-shot.ts` browser `evaluateText` strings.
- [x] 1.3 Add `tests/checks/e2e/wait-for-condition.test.ts` covering immediate/eventual truthy, timeout diagnostics, throwing `diagnostics`, `retryOnThrow` semantics, and zero TS annotations inside `cockpit-shot.ts` browser template strings.
- [x] 1.4 Trim `AGENTS.md` from `7820B` to `6909B` (`< 7600B`, 65 lines) preserving all links, commands, and gate-checked rules.

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm test:page`, `pnpm test:docs`, `pnpm probe:surface-audit`, and `pnpm verify --strict-warnings` and record exact results.
- [x] 2.2 Falsifier: re-introducing `: number` / `Promise<void>` inside `cockpit-shot.ts` browser JS or letting `diagnostics()` mask timeout fails `tests/checks/e2e/wait-for-condition.test.ts`.

## Delivery Record

- 外部行为: E2E 探针从固定盲睡切换为基于 DOM/状态就绪的有界条件轮询（`waitForCondition`），修复 `cockpit-shot.ts` 7 处浏览器内嵌 JS 语法错误，`AGENTS.md` 瘦身至 `6909B`。
- 影响面: `AGENTS.md`, `probes/e2e/cdp-harness.ts`, `probes/e2e/cockpit-shot.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/session.ts`, `tests/checks/README.md`, `tests/checks/e2e/wait-for-condition.test.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: flaky E2E waits / browser JS SyntaxError / root doc byte-budget breach
- 选层理由: `wait-for-condition.test.ts` 在最低单测层验证轮询与超时契约，`pnpm test:page` 在真实 headless Chrome 验证 `page-replay.ts` 与 `cdp-harness.ts`，`verify --strict-warnings` 覆盖类型/lint/surface/doc 门禁。
- 台阶: n/a (tooling & doc budget)
- 实际跑了什么: `tsc -p tsconfig.scripts.json --noEmit` (0 errors), `pnpm lint` (0 errors), `pnpm exec vitest run tests/checks/e2e/` (10/10 files, 60/60 tests PASS), `vm.Script` parse (`cockpit-shot.ts` 18 + `session.ts` 10 + `page-replay.ts` 21 expressions OK), `pnpm test:page` (`ok: true`, `chromeSpawns: 1`, `dictionaryKeys: 880`, `durationMs: 3837`), `pnpm test:docs` (159 executed, 0 skipped), `pnpm probe:surface-audit` (`status=clean`, `root AGENTS.md: 6909B`), `pnpm verify --strict-warnings` (PASS, 32 gates); review blockers B1/B2/B3 resolved via `WaitTimeoutError`/`catchWaitTimeout`, restored `[role=menuitem]/[role=option]`, and once-guarded clicks
- 证据坐标: `runtime/reports/verify/2026-12-27T15-54-16-910Z.json`; `runtime/e2e/dom/report.json`; `tests/checks/e2e/wait-for-condition.test.ts`; `AGENTS.md` (`6909B`, 65 lines)
- 先红检查: prior audit recorded 7 illegal TS annotations (`ms: number` / `Promise<void>`) inside `cockpit-shot.ts` `evaluateText` JS strings, pervasive blind `sleep(300..3000)` calls in `session.ts`/`page-replay.ts`/`cockpit-shot.ts`, and `AGENTS.md` at `7820B`.
- 未执行的检查: none (updated after verification)
- 删除项: 删除了 `probes/e2e/{session,page-replay,cockpit-shot}.ts` 中全部固定盲睡循环、`session.ts`/`page-replay.ts` 中未再使用的 `sleep` 导入、`cockpit-shot.ts` 中 7 处非法内嵌 TS `sleep` 声明，以及 `AGENTS.md` 中 `911B` 冗余措辞。

## Deviation Register

- none: all edits stay strictly inside `probes/e2e/`, `tests/checks/e2e/`, and `AGENTS.md`.
