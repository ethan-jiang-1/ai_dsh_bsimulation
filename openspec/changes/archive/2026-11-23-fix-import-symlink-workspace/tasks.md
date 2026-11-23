# Tasks

## 1. Fix & regression proof

- [x] 1.1 Add failing red regression test `import refuses a symlinked workspace parent directory` in `tests/cli/export.e2e.mjs` (confirmed RED `actual: 0` before fix)
- [x] 1.2 Anchor `importCase` at `dirname(workspace)` when importing into `<workspace>/runs/<case>` in `packages/bizsim-pack/src/lib/case-export.mjs`; confirm `export.e2e.mjs`, `case-export.spec.mjs`, and `compat.e2e.mjs` pass (33/33 PASS)
- [x] 1.3 Sync `checks/test/suite-census.json` and re-cut pack artifacts with `pnpm export-dist`

## 2. Sighting & verification

- [x] 2.1 Real entry: run `bsim import` against `<link-ws>/runs/case-imported` (`tests/cli/export.e2e.mjs`) and run `pnpm verify` (21 gates incl. `pack-install`)
- [x] 2.2 Falsifier: verify `pnpm backlog:prove-red BUG-226-import-symlink-workspace` fails RED under reverse patch and passes GREEN on HEAD

## Delivery Record

- 外部行为: `bsim import` refuses a symlinked `<workspace>` parent when importing into `<workspace>/runs/<case>` instead of writing outside the named workspace (`BUG-226`).
- 影响面: `packages/bizsim-pack/src/lib/case-export.mjs`, `tests/cli/export.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/cli/export.e2e.mjs tests/lib/case/case-export.spec.mjs tests/lib/case/compat.e2e.mjs` (33/33 PASS), `pnpm backlog:prove-red BUG-226-import-symlink-workspace`, `pnpm verify` (21 gates)
- 证据坐标: `tests/cli/export.e2e.mjs#L227-L244`, `packages/bizsim-pack/src/lib/case-export.mjs#L84-L90`
- 先红检查: `import refuses a symlinked workspace parent directory` failed RED (`actual: 0`) before `case-export.mjs` edit and via `prove-red` reverse patch
- 未执行的检查: none (all relevant suites, `prove-red`, and `pnpm verify` run on clean tree)

## Deviation Register

- none: isolated `BUG-226` solo fix change with `run-protocol` delta opened cleanly before resuming `adversarial-fs-matrix` (`skip_specs: true`)
