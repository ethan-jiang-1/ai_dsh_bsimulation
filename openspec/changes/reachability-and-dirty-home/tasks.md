# Tasks

## 1. Dirty-home fixtures, bidirectional reachability spec, cross-consumer e2e, and wiring mutants

- [x] 1.1 Create portable legacy/dirty-home fixture corpus under `tests/fixtures/` (v7 case bundle, schema-1 `setup.json`, pre-upgrade cwd-is-run/blank viewer session log, dead-PID `.bsim.lock` claim) and register it in `tests/README.md`
- [x] 1.2 Add bidirectional validator↔renderer reachability spec under `tests/lib/cockpit/` covering Brief, Process, Cases, and RunSettings valid/degraded/error branches and register it in `tests/lib/README.md`
- [x] 1.3 Add cross-consumer differential and dirty-home matrix e2e suite under `tests/cli/` comparing CLI (`bsim`), Cockpit, Host, and Gates across valid, corrupt, `null`-JSON, symlink-escaped, and legacy-dirty homes
- [x] 1.4 Sync `checks/test/suite-census.json` and add wiring mutants (`M35`–`M36`) in `checks/mutants/run.mjs` verifying reachability and dirty-home assertions

## 2. Sighting & verification

- [ ] 2.1 Real entry: run `pnpm verify` (21 gates incl. `pack-install`), `env -u OPENROUTER_API_KEY -u DEEPSEEK_API_KEY pnpm test`, `pnpm openspec:check`, and `pnpm test:mutants` on a clean tree with zero modifications to `packages/bizsim-pack/src/`
- [x] 2.2 Falsifier: verify `M35` and `M36` kill cleanly against the new reachability and cross-consumer dirty-home suites

## Delivery Record

- 外部行为: `skip_specs: true` — prove bidirectional validator↔renderer reachability across Brief/Process/Cases/RunSettings, cross-consumer error/classification parity across CLI/Cockpit/Host/Gates, and legacy dirty-home regression handling without modifying shipped runtime source.
- 影响面: `tests/fixtures/legacy-homes/`, `tests/README.md`, `tests/lib/cockpit/reachability.spec.mjs`, `tests/lib/README.md`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `tests/lib/cockpit/reachability.spec.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `tests/contracts/{doc-structure,spec-trace}.spec.mjs` (29/29 PASS); `pnpm test:census` (190 suites); `pnpm openspec:check` PASS; `pnpm verify:fast` (19 gates PASS)
- 证据坐标: `tests/lib/cockpit/reachability.spec.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `tests/fixtures/legacy-homes/README.md`, `checks/mutants/run.mjs#M35-M36`
- 先红检查: verified real failure modes before adjusting assertions and targeted mutant kill hooks `M35`–`M36`
- 未执行的检查: `pnpm verify`, `pnpm test`, `pnpm test:mutants` (queued right after Beat 2 clean-tree commit)

## Deviation Register

- none: implementing planned `skip_specs: true` scope of Issue 2 Change 3/3
