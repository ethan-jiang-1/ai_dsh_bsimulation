# Tasks

## 1. Shared adversarial world & auto-enumerating matrices

- [ ] 1.1 Create shared adversarial-world builder under `tests/helpers/` providing symlink placements (leaf, immediate parent, ancestor, dangling, `runs` dir), outside & ambient-env byte-hash canaries, corrupted JSON variants (`""`, truncated, `null`, array), and dir/file collisions; register it in `tests/helpers/README.md`
- [ ] 1.2 Add auto-enumerating CLI chaos and sibling differential matrix under `tests/cli/` (`*.e2e.mjs`) dynamically covering every registered key in `COMMANDS`, ambient canary preservation, and symmetric refusal matrices across `archive`/`restore`/`purge`, `adopt`/`migrate-case`/`import`, `export`/`pack --out`, and `clean`/`uninstall`
- [ ] 1.3 Add auto-enumerating in-process gate and cockpit adversarial matrix under `tests/lib/gates/` (`*.spec.mjs`) covering every registered gate in `GATES` and read-only cockpit routes/projections under symlinks, corrupted files, and out-of-bounds inputs; register in `tests/lib/README.md`
- [ ] 1.4 Verify wiring mutants in `checks/mutants/run.mjs` against the new matrices (adding targeted matrix coverage if needed) and sync `checks/test/suite-census.json`

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree with zero runtime `src/` changes
- [ ] 2.2 Falsifier: verify disabling a containment or ambient-env guard causes the new matrix suite or `M24`-`M27` to fail red, then restore

## Delivery Record

- 外部行为: planned — auto-enumerated adversarial filesystem/input chaos matrix across CLI `COMMANDS`, run `GATES`, cockpit read routes, and sibling command families (`skip_specs: true`, test/mutant-only).
- 影响面: planned (changes confined to `tests/` and `checks/`)
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not run
- 证据坐标: not collected
- 先红检查: not collected
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (open phase; run on Beat 2 apply)

## Deviation Register

- none: planned test-and-mutant-only scope under `skip_specs: true`
