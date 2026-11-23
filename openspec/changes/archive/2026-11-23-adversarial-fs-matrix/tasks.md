# Tasks

## 1. Shared adversarial world & auto-enumerating matrices

- [x] 1.1 Create `tests/helpers/adversarial.mjs` providing symlink placements (`linkParent`, `linkCase`, `runsSymlinkWs`, `runsFileWs`, `danglingLeaf`), outside & ambient-env SHA-256 canaries, and `CORRUPT_JSON` variants (`""`, truncated, `null`, `[]`, string, number, wrong-types); register it in `tests/helpers/README.md`
- [x] 1.2 Add `tests/cli/adversarial-matrix.e2e.mjs` dynamically enumerating every registered key in `COMMANDS` (`cli.mjs`), asserting ambient/outside canary preservation, corrupted `state.json` fail-closed handling, and symmetric refusal matrices across `archive`/`restore`/`purge`, `adopt`/`migrate-case`/`import`, `export`/`pack --out`, and `clean`/`uninstall`
- [x] 1.3 Add `tests/lib/gates/adversarial-matrix.spec.mjs` dynamically enumerating every registered gate in `GATES` (`check.mjs`) and read-only cockpit routes (`cockpit/routes.mjs`) under symlinks, dir-vs-file collisions, run sets, and malformed JSON; register in `tests/lib/README.md`
- [x] 1.4 Add wiring mutants `M28` and `M29` in `checks/mutants/run.mjs` targeting `tests/cli/adversarial-matrix.e2e.mjs` and `tests/lib/gates/adversarial-matrix.spec.mjs`, and sync `checks/test/suite-census.json`

## 2. Sighting & verification

- [x] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test` (187 suites), `pnpm openspec:check`, and `pnpm test:mutants` (29/29 KILLED) on a clean tree with zero runtime `packages/bizsim-pack/` edits
- [x] 2.2 Falsifier: uncovered `BUG-226` (`bsim import` following symlinked `<workspace>` parent) during live matrix execution before its independent fix commit (`c6c478a5`), and verified `M28`/`M29` kill on the updated matrix

## Delivery Record

- 外部行为: auto-enumerated adversarial filesystem/input chaos matrix across all CLI `COMMANDS`, run `GATES`, cockpit read routes, and sibling command families (`skip_specs: true`, zero runtime edits).
- 影响面: `tests/helpers/adversarial.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`, `tests/lib/gates/adversarial-matrix.spec.mjs`, `tests/helpers/README.md`, `tests/lib/README.md`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: clean-tree `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm verify` (21/21 gates PASS incl. `pack-artifact` + `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test` (187 files, 1648/1648 PASS), `pnpm test:mutants` (29/29 KILLED, `M1`-`M29`), `pnpm openspec:check` (PASS)
- 证据坐标: `tests/helpers/adversarial.mjs`, `tests/cli/adversarial-matrix.e2e.mjs`, `tests/lib/gates/adversarial-matrix.spec.mjs`, `checks/mutants/run.mjs#M28-M29`, `runtime/reports/verify/2026-11-23T05-49-00-399Z.json`
- 先红检查: `tests/cli/adversarial-matrix.e2e.mjs` caught `bsim import` following `<link-ws>/runs/case-imported` RED (`actual: 0`, extracted as `BUG-226-import-symlink-workspace` and fixed/closed cleanly at `c6c478a5` before turning GREEN); `tests/lib/gates/adversarial-matrix.spec.mjs` caught gate expectations and `FINAL.md` directory collisions
- 未执行的检查: none (all deterministic gates, suites, and 29 mutants verified green on clean tree)

## Deviation Register

- `BUG-226`: chaos matrix uncovered `importCase` (`case-export.mjs`) missing `<workspace>` parent anchor; fixed independently via `fix-import-symlink-workspace` (`c6c478a5`) while keeping `adversarial-fs-matrix` purely `skip_specs: true` with zero runtime `packages/bizsim-pack/src/` modifications
