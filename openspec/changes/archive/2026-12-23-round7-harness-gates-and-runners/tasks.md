# Tasks

## 1. Harness gates and runners

- [x] 1.1 Write/update regression tests across `tests/checks/` for `BUG-1114..1127`
- [x] 1.2 Implement all 14 surgical fixes in `checks/` and `tools/`
- [x] 1.3 Run targeted `tests/checks/` suites and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `pnpm verify:fast` + targeted `tests/checks/` suites
- [x] 2.2 Falsifier: per-card reverse patches via `pnpm backlog:prove-red --batch`

## Delivery Record

- 外部行为: Repo gates, test runners, backlog ledger readers, and dev scripts fail closed on numeric severities, corrupt ledgers, non-ASCII paths, `..` traversal, false-positive RED output, zero-DA LCOV merges, unresolved lane skips, `NaN` floors, duplicate `SF:` records, prefix-overlapping version/URL checks, wildcard sibling prefixes, global `term-policy` comments, dropped native Rust lint rules, and empty numeric CLI flags.
- 影响面: `checks/quality/lint-ruleset.ts`, `checks/quality/coverage-gate.ts`, `checks/gates/hygiene.ts`, `checks/gates/lib.ts`, `checks/gates/pack.ts`, `checks/gates/vendor.ts`, `checks/gates/surface.ts`, `checks/gates/lint.ts`, `checks/release/handoff.ts`, `checks/terms.ts`, `checks/test/run.ts`, `tools/backlog/archive-ledger.ts`, `tools/backlog/gc.ts`, `tools/backlog/new.ts`, `tools/backlog/prove-red.ts`, `tools/dev/headless.sh`, `tools/dev/runtime-clean.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / runner / toolchain fail-open and coercion
- 选层理由: `tests/checks/**/*.test.ts` exercises each gate, runner, and CLI helper directly in milliseconds without spawning the pack tarball.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts` (13 suites, 233/233 passed) + `pnpm verify:fast` + `pnpm openspec:check`
- 证据坐标: `tests/checks/**/*.test.ts` + `pnpm verify:fast`
- 先红检查: per-card `pnpm backlog:prove-red --batch` executed on Change 1 cards after checkpoint commit
- 未执行的检查: `test:spec`, `test:e2e`, `test:entry` (zero `packages/bizsim-pack/` edits)

## Deviation Register

- none: all 14 defects fixed directly at their owning repo-side modules.
