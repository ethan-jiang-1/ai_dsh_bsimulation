# Tasks

## 1. Pack identity

- [x] 1.1 Split `packIdentity()` into `digest`, `behaviorDigest` and `assetsDigest`; verify a workspace-only change moves assets/full but not behavior, and a skill/src change moves behavior.
- [x] 1.2 Record behavior/assets in `newState`, `RUN_RECORD`, and `CURRENT`; verify an old state/record without the fields still validates and a new one carries them.
- [x] 1.3 Check the new record rows only when the state carries them; verify the record gate passes for old and new cases.

## 2. Compatibility and acceptance

- [x] 2.1 Add the supported-schema range and the `match/accepted/drift/unsupported/unpinned` comparison; verify same-schema drift, accepted drift, unsupported schema, and legacy.
- [x] 2.2 Add `bsim accept-pack <case>` writing `state.pack_accept` and a check-log row; verify a write is refused before acceptance and succeeds after.
- [x] 2.3 Make `bsim status` name the compatibility state and the accept command; verify the four states.

## 3. Copy-forward migration

- [x] 3.1 Add `bsim migrate-case <old> <new>` with a copy that omits state/RUN/RECORD/CURRENT/lock/tmp and writes a new identity; verify the new run id, cleared session, `migrated_from`, and byte-identical old state.
- [x] 3.2 Refuse an unsupported schema, a non-empty target, and a target inside the source; verify each failure leaves nothing half-written.
- [x] 3.3 Register the command, update `bsim --help`, and add a CLI test.

## 4. Docs and closeout

- [x] 4.1 Update the run manual, README, guide 67, the install manual, and the data card; verify the documented accept/migrate commands.
- [x] 4.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: Pack identity exposes full/behavior/assets digests; the pack gate is schema-first and names `bsim accept-pack`; `bsim migrate-case` copies forward with a new identity and leaves the old case byte-identical; RUN_RECORD/CURRENT carry the new fields.
- 影响面: pack-id, state, init, record gate, agent-pack gate, lifecycle/status, new compat/migrate commands, RUN_RECORD template, README/manual/specs.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/lib/compat.test.mjs` (4), `tests/lib/pack-id.test.mjs` (4), `tests/lib/agent-pack.test.mjs` (3).
- 未执行的检查: an actual older tarball installed and continued; a cross-version live turn.

## Deviation Register

- No `run_schema_version` bump: behavior/assets are optional record fields, and a case without them keeps the old full-digest comparison. `SUPPORTED_SCHEMA_MIN` is 7.
