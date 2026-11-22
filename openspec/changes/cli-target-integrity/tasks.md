# Tasks

## 1. One target rule at dispatch

- [ ] 1.1 Red: `tests/cli/target-argument.e2e.mjs` :: `an extra positional argument is refused instead of retargeting the command`
- [ ] 1.2 Red: `tests/cli/target-argument.e2e.mjs` :: `clean refuses to act without an explicit --home`
- [ ] 1.3 Red: `tests/lib/case/case-archive.spec.mjs` :: `restore refuses a target outside a run set`
- [ ] 1.4 `assertPositionalLimit` in `args.mjs`; `positionalMax` per command; enforce in `cli.mjs`
- [ ] 1.5 `clean`/`uninstall` require `--home` after the `--yes`/global-home refusals
- [ ] 1.6 `assertRunSetChild` in `paths.mjs`; wire `restore --to` and `migrate-case`
- [ ] 1.7 Guard: `tests/cli/command-arity.e2e.mjs` (every command refuses a positional; declaration matches usage)
- [ ] 1.8 Update `checks/test/suite-census.json`

## 2. Sighting

- [ ] 2.1 Real entry: the three refusals on the real CLI, and a legal `clean`/`index`/`restore` still works
- [ ] 2.2 Falsifier: remove the arity guard; the first regression goes red and the ambient home is cleaned again

## Delivery Record

- 外部行为: a command acts only on the target the caller names — an undeclared positional argument and a missing required target flag are refused by name, and restore/migrate create a case only inside a run set; every documented invocation behaves as before.
- 影响面: `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scripts/bsim/commands/clean.mjs`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs`, `packages/bizsim-pack/scripts/bsim/commands/check.mjs`, `packages/bizsim-pack/src/lib/paths.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `tests/cli/command-arity.e2e.mjs`, `tests/cli/target-argument.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`, `tests/cli/init-workspace.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: red/green and both cards' `prove-red` recorded after the fix
- 证据坐标: `tests/cli/target-argument.e2e.mjs`, `tests/lib/case/case-archive.spec.mjs`
- 先红检查: the positional was dropped and `clean` deleted the ambient record
- 未执行的检查: none

## Deviation Register

- `import`'s target rule is out of scope (recorded as a residual in BUG-209).
