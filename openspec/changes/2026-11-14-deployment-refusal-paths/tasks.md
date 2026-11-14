# Tasks

## 1. Init BP readability

- [x] 1.1 Red: `tests/cli/case-creation.e2e.mjs` :: `an unreadable BP leaves a fresh workspace without runs`
- [x] 1.2 Probe readability before `ensureRunsDir`/marker

## 2. Restore sidecar containment

- [x] 2.1 Red: `tests/cli/archive.e2e.mjs` :: `a sidecar basename cannot escape runs/`
- [x] 2.2 `path.basename` + runs-root parent check for the default target

## 3. Landing

- [x] 3.1 `pnpm backlog:prove-red` for BUG-056 and BUG-062; record RED/GREEN
- [x] 3.2 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: An unreadable BP is refused before `runs/` exists; a restore with a `..` sidecar basename lands at `<workspace>/runs/<leaf>`, never outside the runs root.
- 影响面: `scripts/bsim/commands/lifecycle.mjs`, `src/lib/case-archive.mjs`, `tests/cli/case-creation.e2e.mjs`, `tests/cli/archive.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new e2e tests (RED before the fix); `pnpm backlog:prove-red` for BUG-056/062 (RED then GREEN); `pnpm test` (160 files/1199 tests); `pnpm verify:fast`
- 证据坐标: `tests/cli/case-creation.e2e.mjs` :: `an unreadable BP leaves a fresh workspace without runs`; `tests/cli/archive.e2e.mjs` :: `a sidecar basename cannot escape runs/`; prove-red outputs
- 先红检查: both e2e tests failed before the fixes (run set left; `<workspace>/escaped` created); each reverse patch was re-run through `prove-red` and failed again
- 未执行的检查: full `pnpm verify` (pack-install) was not run

## Deviation Register

- `BUG-065` was triaged as not a bug: the current deployment spec and D97 explicitly allow creating the bare web profile when missing; it is closed `不修` with a reason and is not carried by this change.
