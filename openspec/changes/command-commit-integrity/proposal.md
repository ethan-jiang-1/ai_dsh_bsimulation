# Proposal: command-commit-integrity

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Eleven commands share one contract: **a command's writes to state, ledger, audit, and
derived files commit together or not at all, and every failure names the artifact and
its class.** Each member broke one instance of that sentence, and each produced a world
a reader can see but the command reported as failed:

- BUG-781 `publish` commits `accepted_working_view`, then fails its PASS row; the retry is refused as "already published", so the case can never gain the row.
- BUG-782 `rerun` rotates `history/iter-0`, commits `basis`/`iteration`, then fails its journal/check rows; the retry is refused by the phase guard.
- BUG-783 `decide --type block_disposition` writes the feedback answer before the decision transaction; a failed decision leaves a recorded answer and clears the pending block.
- BUG-784 `research approve` commits the `research_approve` decision, then fails the mirrored plan; the retry appends a second approval.
- BUG-785 `research record` writes four views of one capture, then fails the BASIS row; the retry allocates SRC-3.
- BUG-786 `research plan` writes `plan.json`, then fails the derived Markdown; the retry cannot reach success while the target is broken.
- BUG-788 `bsim session` commits `session_id`, then fails the journal; the retry early-returns, so the row is lost forever.
- BUG-789 `bsim accept-pack` commits `pack_accept`, then fails the check row; the retry is refused as already accepted.
- BUG-790 `bsim block` writes the request row, then fails the journal; the retry writes a second request.
- BUG-791 `advance --to closed` commits the close, then fails the frozen trace summary; the requirement "a closed run keeps a frozen trace summary" is broken with no command that rebuilds it.
- BUG-792 `research accept` marks `evidence_ready` in `sources.json`, then fails the BASIS row and the journal.

BUG-780 already landed the skeleton for one state + one appended file (`mutateStateWithAudit`),
and BUG-787 gave every failure its artifact-and-class sentence. This change finishes the
skeleton: N files per commit, and every command routed through it.

## 可观察断言

- 入口: each command over a real case whose second (or third) write target is a directory or a symlink — `publish`, `rerun`, `decide --type block_disposition`, `research plan|approve|record|accept`, `session`, `accept-pack`, `block`, `advance --to closed`.
- 看到: the command exits non-zero and every artifact it would have written is byte-identical to the state before it ran — no state change, no ledger row, no audit row, no derived file, no rotation; and the error names the failing artifact and the class.
- 反例: reverting each card's hunk (its `## 红绿证据` reverse patch) makes that card's named regression fail, with the half-committed world restored.

## What Changes

- `mutateStateWithAudit` gains `appends` (one entry per append-only file, existing text + row) and `entries` (full-text files) so one command commits state, compass, ledger, audit, and derived files in one `writeTransaction`; the compass is still rendered before the commit over the post-commit world.
- The research writers split render from write (`planTexts`, `resultsText`, `sourcesText`, `basisWithSourceRow`, `readinessRow`) so a handler can compose four files and hand them to one transaction; the existing `writePlan`/`writeResults`/`writeSources` keep their signatures and become the two-file wrappers.
- `appendDecision` accepts extra full-text entries, so `research approve` commits the decision row and the mirrored plan together.
- `publish` and `advance --to closed` render the frozen trace summary before the commit and include it, so a closed run cannot exist without it.
- `rerun` prepares the carried decision rows, the journal entry, and the PASS row, rotates, then commits all files once; a commit failure undoes the rotation.
- 明确不做：no new gate; no spec delta (the cited requirements already fix these contracts); no change to any artifact format, row format, phase graph, or the refusal text of validation guards — a failed multi-file commit names its transaction entry (`G20`) where it used to name a single file (`G19`); no vendor edit. `advance`'s pre-gate rewrite of the derived `CURRENT.md` and `status`'s single `CURRENT.md` write are named non-members.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

Each member is a conforming repair of an existing requirement (see the Decomposition);
the cited requirements already say "one auditable batch", "one transaction", and "closing
persists a frozen summary", so a delta would restate them.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/state.ts` (`mutateStateWithAudit`), `src/lib/ledger.ts` (`appendDecision`/`appendFeedback`), `src/lib/publish.ts`, `src/lib/research.ts`, `src/lib/trace.ts`, `src/lib/write.ts` (transaction entry names), `packages/bizsim-pack/scripts/bsim/commands/{rerun,research,lifecycle,ledger,compat}.ts`
- Compatibility: no artifact, row, or state format moves; a command now refuses where it used to half-apply.
- Acceptance: the eleven permanent regressions, the new command-level commit matrix, and the existing suites for publish, rerun, research, block, session, compat, lifecycle.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-781-publish-success-audit-atomicity`
- change_count: 1
- this_change: none
- carried_issues: `BUG-782-rerun-audit-atomicity`, `BUG-783-block-disposition-feedback-atomicity`, `BUG-784-research-approve-plan-atomicity`, `BUG-785-research-record-atomicity`, `BUG-786-research-plan-derived-atomicity`, `BUG-788-session-link-journal-atomicity`, `BUG-789-accept-pack-audit-atomicity`, `BUG-790-block-request-audit-atomicity`, `BUG-791-close-trace-freeze-atomicity`, `BUG-792-research-accept-view-atomicity`
- why_this_many: one contract family — a command commits its fact once — and one primitive (`mutateStateWithAudit` + `writeTransaction`); 11 cards, one landing.
- not_split_because: every member needs the same `{ appends, entries }` primitive over the same owners; splitting per command would land the helper four times and leave the non-members half-committing.
- landing_order: research chain (786 → 784 → 785 → 792), lifecycle chain (781 → 782 → 783 → 791), single-write siblings (788 → 789 → 790)

## Change Focus

- primary owner: `src/lib/state.ts::mutateStateWithAudit` + `src/lib/write.ts::writeTransaction`, applied by the command handlers
- seam: state
- bounded question: what may a command leave behind when one of its writes fails?
- adjacent contracts: `run/protocol` (state single writer, decisions, block, research batch), `run/lifecycle` (rerun), `run/evidence` (publish, frozen summary)
- evidence seam: the shipped CLI over a real case with a fault-injected second write target
- not in scope: `archive`/`restore`/`migrate` (a directory move with its own rollback; the row is written inside the moved case), `init` (staging + one rename), `bsim check`'s single failure row (R-026 owns it), gate evaluation
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `src/lib/state.ts` (`mutateStateWithAudit`) and `src/lib/write.ts` (`writeTransaction`), per R-024's one case-I/O channel
- discovery entry: every command's help/usage; the failure itself names the artifact
- earliest capture layer: the helper's commit, asserted at each command entry
