# Tasks

## 1. Guard

- [x] 1.1 Red tests first: `assertWorkspace(<run bundle>)` throws and names the
      parent; `assertWorkspace(<filesystem root>)` throws; a normal empty
      project and a valid workspace still pass.
- [x] 1.2 Add the run-bundle and filesystem-root refusals in
      `src/lib/workspace.mjs`.
- [x] 1.3 Add the CLI/route negative cases: `bsim init --workspace <run>` creates
      nothing; `POST /bizsim/run-settings` with a run workspace creates nothing.

## 2. Verification

- [x] 2.1 `node --test tests/cli/workspace-resolve.test.mjs tests/cli/case-creation.test.mjs tests/lib/cockpit/cockpit-cases.test.mjs`
- [x] 2.2 `pnpm test` (1080 pass, 0 fail)
- [x] 2.3 `pnpm verify:fast` (15 gates PASS)
- [x] 2.4 `pnpm openspec:check` (PASS)

## Delivery Record

- 外部行为: a run bundle and the filesystem root are refused as a workspace by
  `bsim init`, `createCase`, and `POST /bizsim/run-settings`, before any write;
  the run-bundle error names the parent project.
- 影响面: `src/lib/workspace.mjs`; tests in `tests/cli/workspace-resolve`,
  `tests/cli/case-creation`, `tests/lib/cockpit/cockpit-cases`.
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` (1080 pass, 0 fail); `pnpm verify:fast` (15 gates PASS); targeted `node --test tests/cli/workspace-resolve.test.mjs
  tests/cli/case-creation.test.mjs tests/lib/cockpit/cockpit-cases.test.mjs`
  (33 pass); `node runtime/tmp/explore/round2-route.mjs` now refuses the run
  bundle and `/`; the nested `bsim init` command exits non-zero and writes no
  `<case>/runs`.
- 未执行的检查: full `pnpm test` rerun; `pnpm verify` pack-install; live UI
  (not needed for this guard).

## Deviation Register

- none: the guard is one shared function; no second check was added.
