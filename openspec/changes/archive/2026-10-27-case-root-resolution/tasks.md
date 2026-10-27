# Tasks

## 1. Resolver

- [x] 1.1 Add `resolveCasesRoot` with positional > `BSIM_CASES` > unique setup record > `./runs` warning; verify each source and the multi-profile error.
- [x] 1.2 Make `bsim list` and `bsim index` use it; verify a setup-only shell and an explicit root.
- [x] 1.3 Keep `index`'s generated-file guard and add a test that a non-generated `INDEX.md` is not overwritten.

## 2. Guard

- [x] 2.1 Add `assertCaseRoot` for pack, profiles, sessions, `bizsim`, workspace-documents, and the home root; verify each refusal and a user root success.
- [x] 2.2 Use it in `init` and `index`; verify a case created under the OS home and a refusal under `$DSH_HOME/sessions`.
- [x] 2.3 Update the deployment/run-protocol deltas and the data card; verify the documented resolution order.

## 3. Closeout

- [x] 3.1 Update the run manual, README, and install manual; verify the `BSIM_CASES`/setup fallback text.
- [x] 3.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: `bsim list/index` resolve argument > `BSIM_CASES` > unique setup record > `./runs` warning; multiple records fail with names; init/index reject DSH-owned roots.
- 影响面: runs resolver, `assertCaseRoot` in paths/init, tests, data card/manual.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/cli/setup-data.test.mjs` (8) and `tests/lib/portability.test.mjs` (8).
- 未执行的检查: Windows path/case behavior; a real post-setup shell without `BSIM_CASES`.

## Deviation Register

- No home-level project registry and no directory scan; a stale setup root is reported rather than silently replaced by `./runs`.
