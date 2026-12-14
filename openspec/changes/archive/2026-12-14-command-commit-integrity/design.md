# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-781 | `logs/checks.md` is a directory on a successful publish path | status `accepted_working_view`, no PASS row, retry refused | `tests/lib/delivery/publish.spec.ts :: a publish whose audit append fails leaves the status and the log unchanged` |
| BUG-782 | `logs/checks.md` is a directory on a rerun | rotation + `basis`/iteration committed, journal/check rows missing, retry refused by the phase | `tests/cli/commands.spec.ts :: a rerun whose audit append fails leaves no rotation and no state change` |
| BUG-783 | `CURRENT.md` is a directory on `block_disposition` | the feedback answer row survives, the decision does not, the pending block clears | `tests/cli/commands.spec.ts :: a block_disposition whose state commit fails leaves no feedback answer` |
| BUG-784 | `research/` is read-only on `research approve` | DEC row committed, plan still draft, retry appends a second DEC | `tests/cli/commands.spec.ts :: a research approve whose plan write fails leaves no decision row` |
| BUG-785 | `basis/BASIS.md` is a directory on `research record` | results/sources views carry SRC-2, BASIS has no row, retry allocates SRC-3 | `tests/lib/method/research.e2e.ts :: a research record whose BASIS append fails leaves no result and no source` |
| BUG-786 | `research/RESEARCH_PLAN.md` is a directory on `research plan` | `plan.json` updated, Markdown stale, retry cannot succeed | `tests/cli/commands.spec.ts :: a research plan whose derived Markdown write fails leaves no plan.json` |
| BUG-788 | `journal.md` is a directory on `bsim session` | `session_id` committed, journal row lost, retry early-returns | `tests/lib/host/host-session-link.spec.ts :: a session link whose journal append fails leaves no session_id` |
| BUG-789 | `logs/checks.md` is a directory on `accept-pack` | `pack_accept` committed, no audit row, retry refused | `tests/lib/case/compat.e2e.ts :: an accept-pack whose audit append fails leaves no pack_accept` |
| BUG-790 | `journal.md` is a directory on `bsim block` | request row written, journal missing, retry writes a second request | `tests/cli/commands.spec.ts :: a block whose journal append fails leaves no request behind` |
| BUG-791 | `logs/session-summary.json` is a directory on `advance --to closed` | phase `closed`, status `closed_unpublished`, no frozen summary, no command rebuilds it | `tests/cli/commands.spec.ts :: a close whose trace freeze fails leaves the run unclosed at reviewed` |
| BUG-792 | `basis/BASIS.md` is a directory on `research accept` | `sources.json` says `evidence_ready`, BASIS has no row, journal missing | `tests/lib/method/research.e2e.ts :: a research accept whose BASIS write fails leaves no readiness change` |

## Context

- Checked rejected: run (R-019 keeps `bsim` the sole state writer; this repair only widens one commit inside that writer), run (R-024 routes case I/O through `paths.ts`/`write.ts`; the primitive already lives there), run (R-026 keeps `bsim check`'s failure row as one unlocked evaluation + one locked append; unchanged), run (R-029 is about web egress, untouched).
- Plane: deterministic software plane. Owners: `state.mutateStateWithAudit` (state + compass + appends), `write.writeTransaction` (N files, one rollback), `ledger.appendDecision` (row + state), and the eleven handlers.
- Landed precedent: BUG-780 wired `advance` to one state + one appended file; BUG-768 made the compass render over the post-commit world through `pending`; BUG-787 named every write failure by artifact and class. This change generalizes the first, reuses the second, and inherits the third.

## Goals / Non-Goals

- Goal: one commit per command, with the exact artifact named on failure, for every command that writes more than one fact file.
- Non-goal: changing what any command accepts, the artifact formats, the row formats, the phase graph, or the refusal text.

## Decisions

- **One primitive, two shapes.** `mutateStateWithAudit(runDir, mutate, { appends, entries, pending, expect })` commits `state.json`, `CURRENT.md`, each `appends` entry (existing text + row, created with its header when missing), and each `entries` file (full text) in one `writeTransaction`, under the existing lock. `appends` is for append-only ledgers (`logs/checks.md`, `journal.md`, `decisions/DECISIONS.md`, `human/FEEDBACK.md`); `entries` is for whole documents (`research/plan.json`, `RESEARCH_PLAN.md`, `results.json`, `RESULTS.md`, `sources.json`, `BASIS.md`, `logs/session-summary.json`).
- **The compass is rendered before the commit, over the post-commit world.** `deriveCompass(runDir, next, options.pending ?? null)` already takes the pending decision (BUG-768). A command that commits no decision passes nothing; `structure` compares the committed `CURRENT.md` against the committed state, so the derivation must not read a pre-commit view.
- **The research writers split render from write.** `writePlan` becomes `planTexts(plan)` + one `writeTransaction`; `writeResults` becomes `resultsText(data)`; `writeSources` keeps its single write; `appendSourceRow` becomes `basisWithSourceRow(runDir, source)` (returns the whole BASIS text). The handlers compose the multi-file transaction; the old signatures remain so `record`/`approve`/`accept` call sites change in one place.
- **`appendDecision` takes extra entries.** `research approve` computes the approved plan, then calls `appendDecision(..., { entries: planTexts(plan) })`; the row, the state, the compass, and the plan land together.
- **A missing ledger file is created inside the transaction.** `human/FEEDBACK.md` gets its header concatenated in the same entry when absent, instead of a pre-write `writeAtomic` (BUG-783's answer row is one of the appends).
- **Rerun: rotate, then commit, then undo on failure.** The rotation is the only part that moves directories; `rotateRunIterationDirs` already returns `undo`. The carried decision rows, the journal entry, and the PASS row are prepared as texts first, so the commit is one `writeTransaction` of `state.json`, `CURRENT.md`, `decisions/DECISIONS.md`, `journal.md`, and `logs/checks.md`; a commit failure calls `undo()`.
- **The frozen trace summary is rendered, not written, before the commit.** `traceSummaryDocument(runDir)` returns the record entry or null; `freezeTraceSummary` remains a thin writing wrapper (tests and callers that want a standalone write), and the entry is what `publish` and `advance --to closed` commit, so a closed run either has its summary or the close did not happen.
- **Graduation.** Deleted: the hand-built audit-row text in `advance` (one `checkRow`/`checkAppend` owner), and the "commit state, then append" obligation at eleven call sites (one `mutateStateWithAudit`). The four research writers keep thin public wrappers (`writeResults`, `writeSources`, `appendSourceRow`, `updateSourceReadiness`) over the same render functions the handlers use; they have no production caller now, and deleting them is follow-up cleanup, not a second derivation.
- **`block` gets a state-free transaction.** It writes no state: two `appends` (`human/FEEDBACK.md`, `journal.md`) committed through `writeTransaction` with the existing-text read done first.
- **Non-members, named.** `advance` rewrites `CURRENT.md` from the derived state before its gates run (a failure leaves a re-derived view, self-healing, no fact changed) and `status` writes `CURRENT.md` as its only write; `archive`/`restore`/`migrate` move a directory under their own rollback with the row written inside the moved case; `init` commits a staging dir with one rename; `bsim check`'s failure row is a single append (R-026). None of these writes a second fact file that could disagree with a committed one, so none is a member.
- 明确不做：no new gate; no spec delta; no change to `archive`/`restore`/`migrate` (a directory move with its own rollback and its row written inside the moved case); no change to `init` (staging + one rename); no change to `bsim check`'s single audit row (R-026).

## Alternatives

- **Append-first ordering.** Write the ledger row before the state commit. Excluded: a stale-`expect` refusal or a read failure after the append leaves a row for a transition that never happened — the same class, the other direction (BUG-780's review already rejected it).
- **Per-command try/catch rollback.** Each handler saves and restores the files it already wrote. Excluded: eleven rollbacks are eleven chances to be wrong, and the restore itself can fail (`writeTransaction` already owns that rollback once).
- **Best-effort audit rows.** Let the state commit and report the row failure as a warning. Excluded: the cards' contracts say the failure must leave nothing, and BUG-791's requirement makes the summary part of the close.
- Promote to openspec/rejected/: no (local repair; R-019/R-024 already own the single writer and the one case-I/O channel)

## Risks / Trade-offs

- A command now refuses where it used to half-apply. Operators see one error instead of an inconsistent case; the card's reproduction is the same command. The failure text of an injected second write moves from the old single-file wording (`G19: append failed for …`) to the transaction entry (`G20: cannot commit <artifact>: it is not a regular file`) — a wording change the cards' 复现 still shows in its pre-fix form.
- Four existing suites pin the failure shape of `logs/checks.md` (`advance --to validated`, `rerun preserves H0`, `decide adopt fails closed`, `brief --write preflight`). They are read first: if a suite asserts that a refused command still appends a FAIL row, that behavior is the old window-swap and the card's contract wins; if it asserts the transition did not commit, the new transaction satisfies it.
- `tests/contracts/module-surface.spec.ts` pins `state.ts`'s export list; a new export is a deliberate edit in the same commit.
- The `writeTransaction` rollback is now on the success path of every handler, so the matrix that fails each rename position (already committed as `tests/lib/run/transaction-matrix.spec.ts`) is the guard that it stays correct.

## Migration Plan

none: no artifact, row, or state format moves; no stored identity changes.

## Open Questions

none
