# Tasks

## 1. Red test

- [x] 1.1 `tests/cli.test.mjs`: a failing `bsim check` appends a
  `check:<gate>` FAIL row and leaves `state.json`/`CURRENT.md` byte-identical;
  a passing check appends nothing (red first: 11/12 before the fix)

## 2. Implementation

- [x] 2.1 `scripts/bsim/commands/check.mjs`: on a non-ok result, append one
  FAIL row via `appendCheckLog` keyed `check:<gate>`; no writes on pass

## 3. Docs and close

- [x] 3.1 `docs/design/50-run-state.md`: replace "check is read-only" with the
  precise state rule; name the `checks.md` writer set
- [x] 3.2 `docs/design/70-feedback-and-traces.md` and workspace `AGENTS.md`:
  writer rows list init/advance/publish/failing-check
- [x] 3.3 `docs/spec-trace.md`: add the new requirement row at archive time
- [x] 3.4 Run `pnpm verify` + `pnpm test` + `pnpm openspec:check`; archive and
  move the card to 已修
  - closeout note: boxes set from the recorded evidence; the spec-trace row
    exists and `pnpm verify`/`pnpm test` results are in the Delivery Record.
    The 2026-10-22 sweep found these boxes open in an archived change and
    corrected the record; a pre-archive check is the durable fix.

## Delivery Record

- 外部行为: a failing standalone `bsim check` now appends one
  `check:<gate>` FAIL row to `logs/checks.md`; passes and state files are
  untouched.
- 影响面: `scripts/bsim/commands/check.mjs`, `docs/design/50-run-state.md`,
  `docs/design/70-feedback-and-traces.md`, workspace `AGENTS.md`,
  `tests/cli.test.mjs`.
- 实际跑了什么: `node --test tests/cli.test.mjs` red (11/12) before the fix
  and green (12/12) after; `pnpm verify` PASS (9 gates); `pnpm test` 136/136;
  `pnpm openspec:check` PASS with the change active.
- 未执行的检查: no probe/model run; the CLI child-process test covers the
  behavior keylessly.

## Deviation Register

- none: the implementation matches the delta spec scenarios exactly.
