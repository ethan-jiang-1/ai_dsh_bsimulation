# Tasks

## 1. Registry

- [x] 1.1 Add `readSetup(home, profile)` and `writeSetup(home, record)` for schema 2 with schema-1 compatibility; verify a legacy record, a two-profile registry, and a malformed file.
- [x] 1.2 Move `setup` mode detection and the record write to the selected profile; verify two setups in one home keep both entries and use their own mode.
- [x] 1.3 Move `doctor` to the selected entry and add the `setup-record` warning; verify matching, missing, and legacy-other-profile cases.
- [x] 1.4 Make `clean --profile` remove one entry and the whole-file form remove the registry; verify the other profile survives.

## 2. Tests and docs

- [x] 2.1 Update setup/doctor tests to read the registry; verify the schema-1 compatibility fixture still passes.
- [x] 2.2 Update the data card and install manual; verify the documented `setup.json` shape and clean command.
- [x] 2.3 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: `setup.json` is a schema-2 per-profile registry; setup/doctor/clean select one profile; a schema-1 record remains readable and is upgraded on the next write.
- 影响面: env/setup/doctor/clean; setup and boundary tests; manual/guide.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/cli/setup-data.test.mjs` (8), `tests/installation/setup-doctor-boundaries.test.mjs` (8), `tests/cli/setup.test.mjs` (15).
- 未执行的检查: a real two-profile deployment outside the test fake DSH.

## Deviation Register

- The schema-1 file is read compatibly but upgraded only on a write; a second profile's mode no longer leaks into the first.
