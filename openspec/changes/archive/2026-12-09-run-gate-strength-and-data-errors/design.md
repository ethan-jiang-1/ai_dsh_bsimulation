# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-655 | weakened `- Gate:` line | `structure` PASS | `gate-strength.spec.ts` :: the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates |
| BUG-656 | `TBD` conclusion | `assessment` PASS | :: the assessment gate rejects placeholder-only core conclusion and human decision prose |
| BUG-657 | multi-line `- TBD` objective | `frame` PASS | :: the frame gate rejects a multi-line placeholder objective and decision owner |
| BUG-658 | `TBD` readiness summary | `basis` PASS, digest freezes | :: the basis gate rejects a placeholder readiness summary before the digest freezes |
| BUG-659 | `plan_level: sketch` at validated | `plan` PASS | :: the plan gate rejects a sketch candidate plan at validated |
| BUG-660 | `strong_oppose`, no H1 option | `panel` PASS | :: a strong_oppose verdict without H1 options fails the panel gate |
| BUG-661 | `human_owner: TBD` | `scenario` PASS | :: a placeholder scenario trigger or human owner fails the scenario gate |
| BUG-662 | `B-999` driver ref | `scenario` PASS | :: a driver citing an unknown basis id fails the scenario gate |
| BUG-663 | readiness differs across views | `sources` PASS | :: a readiness disagreement between BASIS.md and sources.json fails the sources gate |
| BUG-664 | duplicated `run_id` row | `record` PASS | :: a duplicated identity row in RUN_RECORD fails the record gate |
| BUG-665 | artifact replaced by a directory | `gate crashed: EISDIR` | :: a directory swapped for an artifact fails each gate as data, not a crashed errno |
| BUG-666 | H2 option `accept` | `final` PASS | :: an unknown candidate disposition option fails the final gate instead of skipping the outcome |
| BUG-667 | missing session log | strict probe exit 0 | :: the strict trajectory probe fails a run whose linked session log is missing |

## Context

- Checked rejected: `R-001` (never edit `vendor/dsh`), `R-030` (static typing never
  replaces runtime validation), `R-046` (live probes stay out of `pnpm test`).
- Owners: the gate registry (`lib/check.ts`), each gate module under
  `lib/gates/`, the artifact read layer (`lib/read.ts`), the Markdown predicate
  (`lib/document.ts`), and the trajectory diagnoser. Touched plane: deterministic.
- Constraint measured: the repo's own happy-path fixtures cited `B-002` with a
  one-row basis ledger and wrote table-only or one-line "prose" sections, so the
  fixtures had to be made consistent with the spec before the gates could go red.

## Goals / Non-Goals

- Goals: every gate fails on the shape its spec forbids; every gate failure is a
  data message naming the artifact; one shared predicate for placeholders.
- Non-Goals: no change to the phase table, the advance guards, the brief model, or
  the client.

## Decisions

- **Extract `phaseGates` into `gates/phase-gates.ts`.** The structure gate must
  compare the compass line with the same table `advance` enforces; importing the
  registry would create a cycle. `check.ts` re-exports it so callers are unchanged.
- **Classify wrong file kinds in `caseFiles.read`, not in nine gates.** One read
  owner names the artifact and keeps the original errno `code` so existing
  classifiers still recognize it; `evaluateGate` reports a classified read error
  as data rather than a crash.
- **One placeholder predicate for blocks.** `isPlaceholderBlock` treats an
  all-table body as a placeholder only where prose is required; a readiness
  summary passes `{ allowTable: true }`.
- **Fixtures are part of the contract.** `writeBasis` keeps one row and the
  scenario fixtures cite only declared ids; a test that wants two refs declares
  two rows.

## Alternatives

- A per-gate "is this a directory" guard: rejected — nine copies of one rule.
- Rejecting every table-only prose body including readiness: rejected — the basis
  readiness table is data, not prose.
- Treating an unknown H2 option as a hard crash: rejected — a corrupt ledger is
  data, and the gate names it.
- Promote to openspec/rejected/: no (local gate-strength decisions)

## Risks / Trade-offs

- **Previously-green violating fixtures now fail** (the scenario fixtures and the
  one-row basis). The tests were updated to the spec, not the spec to the tests.
- **The Gate-line comparison is skipped for `reviewed`/blocked states** because the
  writer's line depends on facts (route, disposition) the compass does not carry;
  weakening a reviewed line is still caught when the line names a target.
- **The trajectory smell is additive**; existing clean reports are unchanged.
