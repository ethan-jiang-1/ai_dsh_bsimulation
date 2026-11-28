# Design

## Context

`brief-render.mjs` renders `assessment/DECISION.json` into the marked `<!-- bizsim:brief:start/end -->` region of `ASSESSMENT.md` and `deliverables/FINAL.md`, and stamps `provenance.brief_digest` over `withoutBriefDigest(brief)` and `dispositionSignature(runDir)`.

## Goals / Non-Goals

- **Goals**:
  - Eliminate `evidence:evidence:` / `decision:decision:` duplication when `gaps[].route` already starts with `${route_kind}:`.
  - Keep `### How this run was made` free of the contradictory unvalidated `- decisions recorded: none` line, leaving `### Provenance` as the single decisions-recorded line.
  - Suppress `; no owner/no route` noise on `verified` crux rows without owner/route, while retaining owner/route on `not_verified`/`rejected` rows or populated fields.
  - Auto-sync confirmed `DEC-*` IDs from `decisions/DECISIONS.md` into `provenance.decisions_recorded` on `bsim brief --write` before `briefDigest`, and fail `checkBrief` if any confirmed decision is missing.
- **Non-Goals**:
  - Rejecting historical `gaps[].route` strings that include `${route_kind}:` at `validateBrief` time.

## Decisions

1. **Non-destructive prefix normalization in `renderGaps`**: Strip one leading case-insensitive `${route_kind}:` prefix (and optional spaces) before formatting `route ${kind}:${route}`.
2. **Sync before digesting**: `syncRecordedDecisions(runDir, brief)` reads `decisionRows(runDir)` and merges `confirmed` `DEC-*` IDs into `brief.provenance.decisions_recorded` before `validateBrief`, `briefDigest`, and `renderBriefText`.
3. **Gate check on confirmed ledger IDs**: `checkConfirmedDecisions(runDir, brief, errors)` compares `confirmed` `decisionRows(runDir)` against `brief.provenance.decisions_recorded`. Any `DECISIONS.md` parse/read failure appends to `errors` cleanly without silent collapse.

## Alternatives

- Strictly rejecting `route` values containing `${route_kind}:` in `validateBrief`: rejected because existing/LLM-authored JSONs already emit `evidence:...` prefixes naturally and normalization preserves compatibility cleanly.

## Risks / Trade-offs

- Test helpers (`syncEvidenceHeaders`) and downstream tests that append decisions after an initial brief write must refresh `writeBrief(runDir)` or mutate non-header `DEC-001` occurrences specifically.

## Migration Plan

- Re-running `bsim brief <run> --write` updates older regions and `DECISION.json` in one transaction.
