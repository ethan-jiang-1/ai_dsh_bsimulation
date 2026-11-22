# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-199 | `basis/basis.json` (or sources/panel/PEV) is a symlink outside | the pack counts outside evidence | `tests/lib/delivery/pack.e2e.mjs` :: `an escaping basis symlink fails the pack instead of counting outside evidence` |
| BUG-200 | `logs/present.jsonl` is a symlink outside | outside receipt rows are returned | `tests/lib/evidence/present-receipt.spec.mjs` :: `an escaping receipt file is refused, not followed` |
| BUG-201 | `state.json` is a symlink outside | the outside `session_id` becomes the owner | `tests/lib/host/host-workspace.spec.mjs` :: `an escaping state symlink is not read as the case owner` |
| BUG-204 | `AGENTS.md` is a symlink outside | drift says "missing" | `tests/lib/run/run.spec.mjs` :: `an escaping manual symlink is unreadable, not missing` |

## Context

W2 made `caseFiles`/`finalFile` the only case readers for gates, projection,
process, and the document readers, and added a static rule for those files. The
four sites here predate that but were outside the rule's list. Each has its own
fold: pack → "not provided", receipt → rows, host → owner string, manual →
missing. The rule is one sentence; the fixes differ only in how each consumer
reports the failure.

## Goals / Non-Goals

Goals: every one of the four reads goes through `caseFiles`/`readState`; an
escaping symlink is a `G18` (or, for the manual warning, an explicit unreadable
item) and never outside bytes; the rule covers the two files that become pure
case readers.

Non-goals: a new route, a new containment rule, changing the G17/G18 taxonomy,
or re-rendering readable cases.

## Decisions

1. **One reader, four consumers.** `caseFiles(runDir)` for the three file reads;
   `readState(run)` for the host owner (it already wraps `caseFiles`). The
   consumers keep their own missing/degrade behavior for *non-containment*
   failures only.
2. **Containment errors are not degradable.** Pack appendices rethrow
   `GrammarError`; a JSON/parse error still renders "not provided". The receipt
   reader lets the `G18` out; `findReceiptContainmentError` catches it and
   returns it, preserving its "returns an error" contract.
3. **The manual warning gets an `unreadable` channel.** `manualDrift` returns
   `{stale, missing, unreadable}`; `describeManualDrift` prints
   `unreadable <files>` after stale/missing. A status command keeps working and
   stops lying; the test asserts the file is unreadable and not missing.
4. **The guard names only pure case readers.** `lib/pack.mjs` and
   `lib/present-receipt.mjs` join the `raw case read` rule. `lib/manual.mjs` and
   `host/workspace.mjs` still use `fs` for non-case paths (pack scaffold; the
   run-bundle predicate), so their guard is the named regression test; the host
   file becomes rule-eligible in the run-bundle change.
5. **No spec-trace row change.** The requirement already has one row; the change
   adds scenarios, not a requirement.

## Alternatives

- **Keep the folds and only add tests** (lost): the outside bytes are still read;
  the test would assert the bug.
- **Make pack throw on any malformed appendix** (lost): the pack intentionally
  degrades a malformed optional appendix; only containment is fatal.
- **Return `{ok,error}` from the receipt reader** (lost): its callers already
  treat rows as the data; the containment error belongs in the error channel.

## Risks / Trade-offs

- `bsim pack` on a case with an escaping symlink now fails instead of rendering a
  degraded page; that is the intended fail-closed behavior, and the message names
  the offending path.
- `bsim publish` fails earlier (at `findPresentReceipt`) for an escaping receipt
  file; the failure names `G18`, not a missing receipt.
- The host owner read now throws on an escaping state symlink; `enterSession`
  surfaces it to the route (a 400-class failure), which is the correct answer for
  a tampered case.

## Migration Plan

No migration. A readable case behaves exactly as before; a symlinked case is
refused.

## Open Questions

none: the reader, the degrade boundary, the manual channel, and the guard list
are decided here.
