# Design: upgrade-migration-and-smoke-integrity

## Context

Exploratory audit C9 uncovered seven independent cracks across the cross-version upgrade, `accept-pack`, `migrate-case`, pre-v11 compatibility, `doctor --data`, and `upgrade-smoke` chain (`BUG-361..BUG-367`, Family F7). Because `checks/release/upgrade-smoke.mjs` had itself rotted (passing `.ts` to `--dsh` and migrating outside `<workspace>/runs/`), none of these regressions were exercised together against a real installed upgrade flow.

## Goals / Non-Goals

- **Goals:**
  - Make `node checks/release/upgrade-smoke.mjs` pass end-to-end on HEAD against real historical tarball/git-archive upgrades.
  - Honor `state.pack_accept.version` ahead of `state.created_with` in run-local `bin/bsim.mjs`.
  - Allow `migrate-case` to migrate unversioned legacy cases cleanly, filter transient `.bsim.lock*` reclaim files, and refresh pack manuals + `bin/bsim*` resolvers.
  - Keep pre-v11 (`run_schema_version < 11`) cases without `state.language` passing `checkStructure` when `CURRENT.md` omits `- language:`.
  - Align `doctor --data` plugin-remove hints with `uninstall.mjs` (`--profile <name>`) and scrub checkout-relative paths from `describeManualDrift`.
- **Non-Goals:**
  - Deciding the deleted-local-tarball upgrade contract (`2026-12-03-local-tarball-upgrade-deleted-tarball-contract.md`), which remains open for user ruling.
  - Modifying `vendor/dsh/` or re-cutting `_dist/` release tarballs inside this bug-fix change.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-361` | Running `node checks/release/upgrade-smoke.mjs` on HEAD | Refused `.ts` `--dsh` and non-`runs/` migrate target | `tests/checks/release/install-literals.test.mjs :: upgrade-smoke uses non-ts --dsh wrapper and migrates inside workspace runs/` + real `node checks/release/upgrade-smoke.mjs` |
| `BUG-362` | Running `./bin/bsim` after upgrade + `accept-pack` without `BSIM_PACK` | Exits 127 looking only for `created_with` version | `tests/cli/resolver.e2e.mjs :: run-local bin/bsim honors state.pack_accept.version after upgrade without BSIM_PACK` |
| `BUG-363` | `bsim migrate-case` on an unversioned legacy case | Crashes in `validateState` (`run_schema_version: undefined`) and writes `undefined` into `RUN_RECORD.md` | `tests/lib/case/compat.e2e.mjs :: migrate-case migrates an unversioned legacy case cleanly and records legacy schema in RUN_RECORD.md` |
| `BUG-364` | `bsim check --gate structure` on schema-10 case without `- language:` in `CURRENT.md` | Fails with `CURRENT.md is not derived from state.json (language mismatch)` | `tests/lib/gates/gates.spec.mjs :: structure gate allows pre-v11 schema-10 compass without language line while enforcing v11 language` |
| `BUG-365` | `bsim doctor --data [--profile <name>]` | Delete hints omit `--profile <name>` in `dsh plugin remove` | `tests/cli/setup-data.e2e.mjs :: doctor --data delete hints include --profile <name> for default and custom profiles` |
| `BUG-366` | `bsim migrate-case` on case with `.bsim.lock.reclaim` and old manuals/`bin/bsim.mjs` | Target retains `.bsim.lock.reclaim`, stale manuals (`bsim status` warns drift), and old `bin/bsim.mjs` | `tests/lib/case/compat.e2e.mjs :: migrate-case omits transient lock reclaim files and refreshes pack manuals and bin/bsim resolvers` |
| `BUG-367` | `describeManualDrift` on stale manual in installed pack | Emits checkout-relative `packages/bizsim-pack/scaffold` | `tests/lib/case/portability.e2e.mjs :: describeManualDrift warning never leaks checkout-relative packages/bizsim-pack/scaffold path` |

1. **Single-source `MANUAL_FILES` & `writeRunCli`**: Export `MANUAL_FILES` from `src/lib/manual.mjs` and `writeRunCli` from `src/lib/init.mjs` so `migrate.mjs` refreshes the exact same root manuals, `reference/*` (when `reference/PHASES.md` exists, matching `manual.mjs::manualDrift`), and `bin/bsim{,.mjs,.cmd}` that `initRun` creates and `manualDrift` checks.
2. **Preserve unversioned legacy semantics in `transferCaseIdentity` & `writeRunRecord`**: Deleting `run_schema_version` when `undefined` and stamping `'legacy'` in `RUN_RECORD.md` matches `src/lib/gates/record.mjs` (`Number('legacy')` -> `legacy: true`) so `bsim check --gate record` passes without fabricating a schema number.
3. **Priority order in `bin/bsim.mjs`**: Check `state.pack_accept?.version` before `state.created_with`, falling back to `created_with` if `pack_accept.version` is absent or not installed, and reporting all expected versions on exit 127.

## Alternatives

- **Unconditionally copying `reference/*` during `migrate-case`**: Rejected because `manual.mjs` explicitly treats runs without `reference/PHASES.md` as pre-reference legacy runs; preserving that boundary avoids altering legacy directory layouts unnecessarily while eliminating drift for all reference-era runs.

## Risks / Trade-offs

- Because `packages/bizsim-pack/` changed after the last release cut (`da6c411e`), `checks/release/artifact-manifest.json` stays out-of-date until `pnpm export-dist` is intentionally run at release time; this is an expected advisory warning in `verify:fast` and should not be silently overwritten inside a bug-fix commit.
