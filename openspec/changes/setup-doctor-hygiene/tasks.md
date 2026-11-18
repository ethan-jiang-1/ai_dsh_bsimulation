# Tasks

## 1. <group>

- [x] 1.1 <red test first, named with its lane suffix (.spec / .e2e / .entry; tests/checks/**/*.test)>
- [x] 1.2 <implementation>
- [x] 1.3 <docs + decision entry>

## 2. Sighting

- [x] 2.1 Real entry: <who> does <what> at <entry>; record where you saw it
- [x] 2.2 Falsifier: break <line>; <check> must go red; restore it

## Delivery Record

- 外部行为: `bsim setup` rejects a valueless `--port` as a usage error before touching the host, and a failed host preflight leaves no `--create` workspace; the printed verification command carries the recorded workspace and `dsh`; `bsim doctor` warns (not fails) on a version-changing upgrade, probes the recorded `dsh` when none is given, treats a symlinked spelling of the recorded home as the same home, and does not fail a deployment that recorded no workspace.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/setup.e2e.mjs`, `tests/cli/setup-boundaries.e2e.mjs`, `tests/installation/setup-doctor-boundaries.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the six tests run by name against the pre-fix commands (all red: port 1 recorded, workspace left behind, digest failure, printed doctor failing, bare dsh probed, symlinked home failed) and after the fix (all green); `pnpm test:census` (175 suites); `pnpm test:spec` (76 files), `pnpm test:e2e` (47 files); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-147/149/150/157/158/159.
- 证据坐标: `tests/cli/setup.e2e.mjs` :: `a valueless --port is a usage error, not port 1`, `a version-changing upgrade is a doctor warning, not a failure`, `the doctor command setup prints for a no-workspace setup exits 0`, `doctor uses the recorded dsh when no --dsh is given`; `tests/cli/setup-boundaries.e2e.mjs` :: `a failed dsh preflight leaves no created workspace`; `tests/installation/setup-doctor-boundaries.e2e.mjs` :: `a symlinked spelling of the same home passes`.
- 先红检查: before the fix a valueless `--port` recorded 1, `--create` made the workspace before a missing-dsh failure, a version-changing upgrade failed the digest check, the printed doctor command failed for a no-workspace record, doctor probed the bare `dsh`, and a symlinked home failed `setup-home`.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (CLI commands).

## Deviation Register

- deviation: the printed doctor command now carries `--workspace`/`--dsh` (the deployment it describes); the existing `--create` boundary test was rewritten because the preflight now runs before the workspace is created (the old assertion encoded the residue the card removes). | <deviation + basis + landing place>
