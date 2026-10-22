# Tasks

## 1. Red test

- [ ] 1.1 `tests/cli.test.mjs`: a failing `bsim check` appends a
  `check:<gate>` FAIL row and leaves `state.json`/`CURRENT.md` byte-identical;
  a passing check appends nothing (red first)

## 2. Implementation

- [ ] 2.1 `scripts/bsim/commands/check.mjs`: on a non-ok result, append one
  FAIL row via `appendCheckLog` keyed `check:<gate>`; no writes on pass

## 3. Docs and close

- [ ] 3.1 `docs/design/50-run-state.md`: replace "check is read-only" with the
  precise state rule; name the `checks.md` writer set
- [ ] 3.2 `docs/design/70-feedback-and-traces.md` and workspace `AGENTS.md`:
  writer rows list init/advance/publish/failing-check
- [ ] 3.3 `docs/spec-trace.md`: add the new requirement row at archive time
- [ ] 3.4 Run `pnpm verify` + `pnpm test` + `pnpm openspec:check`; archive and
  move the card to 已修

## Delivery Record

- 外部行为: pending — this change is open; nothing landed yet.
- 影响面: pending.
- 实际跑了什么: nothing yet.
- 未执行的检查: all, until landing.

## Deviation Register

- none: no deviations so far.
