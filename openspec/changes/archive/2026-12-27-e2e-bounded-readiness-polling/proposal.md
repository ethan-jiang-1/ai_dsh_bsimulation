# Proposal: e2e-bounded-readiness-polling

## Why

Audit #11 found pervasive unconditional blind sleeps (`sleep(300..3000)` and `setTimeout(800..1500)`) across `probes/e2e/{session,page-replay,cockpit-shot}.ts`, plus 7 invalid TypeScript parameter/return annotations (`const sleep = (ms: number): Promise<void> => ...`) embedded inside plain-JS Chrome `evaluateText(...)` strings in `probes/e2e/cockpit-shot.ts` that fail with a V8 `SyntaxError` at runtime. Audit #5 nit noted `AGENTS.md` stood at `7820B` (close to the `7900B` ceiling).

## 可观察断言

- 入口: `probes/e2e/cdp-harness.ts` (`waitForCondition`), `probes/e2e/{session,page-replay,cockpit-shot}.ts`, `AGENTS.md`
- 看到: 各 E2E 探针以 `waitForCondition` 轮询真实 DOM/状态就绪并在超时时给出带 `label` / `timeoutMs` / 安全捕获 `diagnostics` 的错误；`cockpit-shot.ts` 浏览器模板字符串无 TS 类型注解；`AGENTS.md` `6909B`（`< 7600B`）。
- 反例: 若 `cockpit-shot.ts` 内嵌 JS 重新混入 `: number` / `Promise<void>` 或 `waitForCondition` 让抛错的 `diagnostics` 掩盖超时错误，`tests/checks/e2e/wait-for-condition.test.ts` 必红。

## What Changes

- 在 `probes/e2e/cdp-harness.ts` 导出 `WaitForConditionOptions<T>` 与 `waitForCondition<T>`（默认 `pollMs: 50`、`>= 10ms`、默认 `check()` 抛错快速失败、`retryOnThrow: true` 重试并附 `lastError`、超时安全捕获 `diagnostics?.()`）。并将 `navigate()` 中 `sleep(200)` 缩至 `<= 100ms` 且附注释。
- 将 `probes/e2e/session.ts`、`probes/e2e/page-replay.ts`、`probes/e2e/cockpit-shot.ts` 中全部盲睡替换为基于 `waitForCondition` 的 DOM/状态就绪轮询（仅保留 `cockpit-shot.ts` 中 1 处 `await sleep(80)` Escape 弹窗动画沉降注释），并移除 `session.ts`/`page-replay.ts` 未再使用的 `sleep` 导入。
- 修复 `probes/e2e/cockpit-shot.ts` 全部 7 处内嵌 Chrome JS 字符串里的非法 TS 类型注解（`ms: number` / `Promise<void>`）。
- 新增 `tests/checks/e2e/wait-for-condition.test.ts` 覆盖全部核心行为与 `cockpit-shot.ts` 零内嵌 TS 注解回归检查。
- 将 `AGENTS.md` 从 `7820B`（66 行）精简至 `6909B`（65 行），完整保留所有入口链接、命令与安全/隔离/便携规则。
- 明确不做：不修改 `vendor/dsh/`、不修改 `packages/bizsim-pack/src/` 生产运行时源码。

## Capabilities

### New Capabilities

- none: E2E probe readiness polling & root doc budget (`seam: tooling`)

### Modified Capabilities

- none: tooling-only hardening (`--no-spec`)

## Impact

- Owner files: `AGENTS.md`, `probes/e2e/cdp-harness.ts`, `probes/e2e/cockpit-shot.ts`, `probes/e2e/page-replay.ts`, `probes/e2e/session.ts`, `tests/checks/README.md`, `tests/checks/e2e/wait-for-condition.test.ts`
- Compatibility: preserves existing CLI flags, JSON report fields, and error messages in all E2E probes.
- Acceptance: `tests/checks/e2e/wait-for-condition.test.ts`, `pnpm test:page`, `pnpm test:docs`, `pnpm probe:surface-audit`, `pnpm verify --strict-warnings` (32/32 PASS), `wc -c AGENTS.md` (`< 7600`).

## Decomposition

- source_issue: `2026-12-27-e2e-bounded-readiness-polling`
- change_count: 1
- this_change: `e2e-bounded-readiness-polling`
- carried_issues: none
- why_this_many: Single `seam: tooling` change bundling bounded readiness polling, the `cockpit-shot.ts` V8 syntax bug, and the `AGENTS.md` byte-budget nit.
- not_split_because: All edits verify cleanly under the same E2E tooling + doc/surface + verify sweep.
- landing_order: 5

## Change Focus

- primary owner: `probes/e2e/cdp-harness.ts`
- seam: tooling
- bounded question: Can all blind E2E probe sleeps and embedded TS annotations be eliminated using one shared bounded polling helper?
- adjacent contracts: `probes/e2e/shared.ts`, `checks/gates/surface-source.ts`, `checks/gates/dev-parity.ts`, `checks/gates/dev-isolation.ts`, `checks/gates/hygiene.ts`
- evidence seam: `tests/checks/e2e/wait-for-condition.test.ts`, `pnpm test:page`, `pnpm test:docs`, `pnpm probe:surface-audit`, `pnpm verify --strict-warnings`
- not in scope: `vendor/dsh/`, `packages/bizsim-pack/src/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/cdp-harness.ts`
- discovery entry: `pnpm test:page`
- earliest capture layer: `tests/checks/e2e/wait-for-condition.test.ts`
