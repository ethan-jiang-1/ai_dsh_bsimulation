# Tasks

## 1. Pack identity

- [x] 1.1 Add `packIdentity()` and a deterministic digest over package.json, cordis.patch.yml, presets, workspace, src, and scripts; verify the same tree yields the same digest and a changed preset changes it.
- [x] 1.2 Bump `RUN_SCHEMA_VERSION` to 10, write `agent_pack` in state and `RUN_RECORD`, and validate it for v10; verify a v9 fixture remains valid and a v10 fixture without it fails.
- [x] 1.3 Add `bsim status` warnings and `bsim check --gate pack`; verify same/mismatch/legacy fixtures.

## 2. Relocatable entry and case root

- [x] 2.1 Replace the absolute `bin/bsim` with a resolver (`BSIM_PACK` -> PATH -> repository fallback); verify a moved case runs with `BSIM_PACK` and fails with a named instruction without it.
- [x] 2.2 Resolve `BSIM_CASES` before `./runs` for `bsim list/index`; verify explicit root, env root, and default root.
- [x] 2.3 Remove absolute paths from case-written logs, starting with publish; verify a case tree has no `/Users/` or `ai_dsh_bsimulation` string.

## 3. Closed versus published

- [x] 3.1 Add `closed_unpublished`, update labels/compass/entry skill, and make `advance --to closed` write it; verify a closed-unpublished run offers `deliver`, not "published".
- [x] 3.2 Make `publish` the only writer of `accepted_working_view` and reject a second publish; verify the lifecycle test and the real `case-haitai-2` shape is explained as legacy.
- [x] 3.3 Update `run-gates` publish scenarios and `docs/design/50-run-state.md`; verify `pnpm openspec:check` and the spec-trace guard.

## 4. Trace and docs

- [x] 4.1 Make the missing-session-log messages name local execution evidence; verify `bsim publish`/`trace` on a moved case fail with the new text.
- [x] 4.2 Update the run manual, OPERATIONS, and pack README; verify the documented `bin/bsim`, `BSIM_CASES`, and status commands.
- [x] 4.3 Add the delivery record and deviation register after the narrowest checks run.

## Delivery Record

- 外部行为: v10 runs record the pack identity; `status` warns and writes fail on a mismatch; `bin/bsim` resolves `BSIM_PACK`/PATH/repo; `BSIM_CASES` selects the list root; `closed_unpublished` is distinct from `accepted_working_view`; publish logs are relative.
- 影响面: state/record/pack gate, init wrapper, check registry, publish, navigation, write-command preflight, run manual and references.
- 实际跑了什么: `pnpm verify` (12 gates PASS), `pnpm test` (431 pass), `pnpm openspec:check` PASS, `pnpm test:coverage` (95.10 / 80.07 / 95.99); focused moved-case, pack-mismatch, and publish-twice tests.
- 未执行的检查: a real Web model turn on a moved case; no v9 migration (intentional).

## Deviation Register

- The existing `runs/case-haitai-2` is a v9 closed+accepted case; it is intentionally not rewritten and is reported as unpinned. This is the declared no-migration boundary, not a silent skip.
