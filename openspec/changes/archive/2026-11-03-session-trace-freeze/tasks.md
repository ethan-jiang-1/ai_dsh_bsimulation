# Tasks

## 1. Freeze at close

- [x] 1.1 `lib/trace.mjs` writes `logs/session-summary.json` from the projection it
  already computes, with `schema`, `frozen_at`, `source` (session id, portable log
  path, preset) — verified by `tests/lib/evidence/trace.test.mjs`
- [x] 1.2 `advance --to closed` calls it best-effort, so a cleared home cannot fail
  a legitimate close — verified by the existing advance tests staying green

## 2. Fall back in `bsim trace`

- [x] 2.1 `traceRun` reads the frozen record only when the live log yields no
  summary, and prints the frozen time and source — verified by the new test's
  "home removed" assertion
- [x] 2.2 A readable log is never displaced by the frozen record — verified by the
  same test's "live log wins" assertion

## 3. Contract and prose

- [x] 3.1 `70-feedback-and-traces` says what the frozen record is and what it is
  not (a recording, not a re-read; no event replay) — verified by `pnpm verify`
- [x] 3.2 `docs/decisions.md` gains the D-line this change chose — verified by the
  decision-ledger guard

## Delivery Record

- 外部行为: close 时冻结投影到 `logs/session-summary.json`；log 消失后 `bsim trace` 回落并标注时间与来源
- 影响面: `lib/trace.mjs`、`commands/lifecycle.mjs`、70 号设计页、D 行
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm verify` 15 gates PASS；`pnpm test` **943/943**；`pnpm openspec:check` PASS；`tests/lib/evidence/trace.test.mjs` 19/19
- 未执行的检查: 真实 DSH 会话下的端到端验证（`probes/e2e/session.mjs`）未跑——本轮只用合成的 session log 覆盖了冻结与回落两条路径；`--events` 从冻结摘要重放明确不在范围内

## Deviation Register

- none: 计划与实现一致
