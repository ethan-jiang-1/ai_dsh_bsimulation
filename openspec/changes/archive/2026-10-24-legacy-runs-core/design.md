# Design

## Context

`run-protocol` is one capability with 42 requirements. Nineteen archived changes
have a delta on it. Five requirements are the v7/v8 compatibility headline; this
change moves the first three into a new `legacy-runs` capability:

- `Legacy runs keep their contract`
- `The reference move keeps the v7 gate`
- `The v8 structure gate follows the current phase`

The other two headline requirements (`A v8 case starts without later-phase
artifacts`, `The v8 frame carries the H0 question`) land in
`legacy-runs-frame`. The five requirements that still carry an embedded
v7/v8/legacy clause are not touched; they need `MODIFIED` splitting in
`run-protocol-slim`.

## Goals / Non-Goals

- Goal: move the three requirements verbatim; no gate, test, or run behavior
  changes.
- Goal: create one new capability with one Purpose and one owning file.
- Goal: keep `docs/spec-trace.md` at exactly one row per requirement.
- Non-goal: remove the five embedded compatibility clauses.
- Non-goal: reword or shorten the moved requirements.
- Non-goal: change `bsim`, a run, or an archived change.

## Decisions

1. **REMOVED + ADDED, not a copy-and-delete.** The `run-protocol` delta lists
   the three headings with Reason/Migration pointing at `legacy-runs`; the new
   capability's delta carries the full requirement text and scenarios. The
   OpenSpec archive applies the removal and creates the new main spec. The
   requirement names, text, and scenarios do not change.

2. **The method row and spec-trace rows move after archive.** `openspec/specs/
   legacy-runs/spec.md` does not exist until the archive runs. Adding the
   `legacy-runs` row to the Step 2 table before that makes `pnpm verify` red
   because the process gate requires a spec for every row. Adding the
   `legacy-runs` trace rows before the main spec exists makes the `spec-trace`
   guard red. Both edits go in the archive commit, with the generated main spec.

3. **The moved tests do not move.** The three `docs/spec-trace.md` rows keep
   their existing test targets (`tests/lib/run-record.test.mjs`,
   `tests/lib/run.test.mjs`, `tests/lib/on-demand.test.mjs`); only the
   capability column changes. This is a spec move, not a new proof obligation.

4. **The capability is `legacy-runs`, not a v8-only bucket.** The Purpose says
   v7/v8 compatibility; the core uses it for the v7 reference gate, the legacy
   gate skip, and the v8 structure gate. The frame change adds the v8 init and
   frame requirements.

## Alternatives

- **Move all five headline requirements in one change.** Rejected: five ADDED
  requirements exceed the 2/4 envelope, and the card already fixes the split at
  three plus two.
- **Edit `run-protocol` in place and delete the old text.** Rejected: the point
  is a capability boundary; deleting without a REMOVED/Migration record loses
  the audit trail and the reason.
- **Move the five embedded requirements now.** Rejected: they mix current
  behavior with compatibility clauses; they need `MODIFIED`, not a verbatim
  move, and the card explicitly defers them to `run-protocol-slim`.
- **Put `legacy-runs` in a new directory without a Purpose.** Rejected: a new
  capability needs a Purpose (50+ characters) or `openspec validate --strict`
  reports it; the Purpose is what the archive copies into the main spec.

## Risks / Trade-offs

- **A verbatim move can hide a broken reference.** Mitigation: the
  `spec-trace` guard and the existing tests are the detector; the archive must
  keep the same test names.
- **The process gate can go red during the landing sequence.** Mitigation: the
  method row and trace rows are added after the main spec exists, in the same
  commit as the archive.
- **The archive index is stale after archive.** Mitigation: `pnpm openspec:index`
  and `pnpm openspec:check` before the commit.
- **The capability count grows from 9 to 10.** Mitigation: the method table and
  process gate are updated together; the card's follow-up `run-protocol-slim`
  owns the remaining mixed requirements.

## Migration Plan

1. Open `legacy-runs-core` (this change) with the proposal, design, and tasks.
2. Land the delta specs (`legacy-runs` ADDED, `run-protocol` REMOVED) and the
   tests/gates; `openspec validate --strict` green.
3. Archive; the main `legacy-runs/spec.md` appears and the three requirements
   leave `run-protocol`.
4. Add the method row, move the three `spec-trace` rows, regenerate
   `INDEX.md`, and verify.
5. Open `legacy-runs-frame` for the remaining two headline requirements.
