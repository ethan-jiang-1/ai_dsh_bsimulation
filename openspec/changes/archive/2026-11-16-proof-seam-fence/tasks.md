# Tasks

## 1. Fence

- [x] 1.1 Red: `tests/contracts/spec-trace.spec.mjs` :: `the helper fence follows an internal suite moved outside tests/lib`
- [x] 1.2 Export one `internalHelperSuites` from `checks/gates/openspec.mjs`; match basenames under `tests/**` and allow only `tests/cli/*.e2e.mjs`
- [x] 1.3 Import it in the spec-trace test and remove the second copy

## 2. Docs

- [x] 2.1 Update `openspec/AGENTS.md` with the basename rule and the CLI e2e exception

## 3. Sighting

- [x] 3.1 Real entry: doctor one `docs/spec-trace.md` run-gates row to `tests/cli/env.spec.mjs`; `pnpm openspec:check` must go red; restore the row
- [x] 3.2 Falsifier: restore the `tests/lib`-only regex; the named fence test must go red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red BUG-081-spec-trace-helper-fence-after-move`; record RED/GREEN
- [x] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: a run-gates proof or mutant suite naming an internal-helper basename is rejected anywhere under `tests/**`, except a `tests/cli/*.e2e.mjs` public CLI seam; a moved helper can no longer slip past the fence.
- 影响面: `checks/gates/openspec.mjs`, `tests/contracts/spec-trace.spec.mjs`, `openspec/AGENTS.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the new fence test (RED before the basename rule, GREEN after); the fixed→buggy reverse patch re-ran that test RED and the restored tree GREEN; `node --test tests/contracts/spec-trace.spec.mjs` (6 pass) and `tests/checks/lane-ssot.test.mjs`; `pnpm backlog:prove-red BUG-081-spec-trace-helper-fence-after-move` (RED then GREEN); `pnpm test:spec` (66 files), `pnpm test:checks` (53 files), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/contracts/spec-trace.spec.mjs` :: `the helper fence follows an internal suite moved outside tests/lib`; prove-red output.
- 先红检查: before the fix `seamProofErrors` returned no error for a run-gates row at `tests/cli/env.spec.mjs` (`0 !== 1`); with the reverse patch applied to the fixed gate the same assertion failed; `tests/lib` cases and the `calc.e2e` exclusion stayed green.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
