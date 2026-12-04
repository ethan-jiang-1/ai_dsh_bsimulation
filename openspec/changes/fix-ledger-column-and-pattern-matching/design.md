# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-499 | Reordered `BASIS.md ## Sources` (`source_id \| readiness \| ... \| owner`) + `updateSourceReadiness` | Overwrites `cells[5]` (`owner`) instead of `readiness` | `tests/lib/method/research.e2e.mjs :: updateSourceReadiness resolves source_id and readiness by column header order instead of fixed indices` |
| BUG-501 | Reordered `assessment/DECISIONS.md` or `reviewer = "human:   "` | Reads columns by `[0..8]` index or accepts empty human name | `tests/lib/gates/did-settlement.e2e.mjs :: checkAssessment resolves columns by table headers and rejects bare human reviewer prefix` |
| BUG-491 | `B-1a` in `BASIS.md` + `B-002` only in `basis.json` | Accepts `B-1a` in ID check and skips JSON/MD cross-check (`allMarkdownIds.size === 0`) | `tests/lib/gates/sources.spec.mjs :: checkBasis rejects non-numeric B-1a suffixes consistently and catches JSON to MD drift` |
| BUG-492 | Split panel verdicts + `## Dissent` written as `- none` / `* 无` | `isNoDissent` fails to strip bullet prefix, allowing zero real dissent | `tests/lib/gates/gates.spec.mjs :: checkPanel rejects bullet-prefixed no-dissent lines on split verdicts while accepting real bulleted dissent` |

## Context

Markdown tables in BizSim are specified by column header names rather than rigid column positions, and panel/basis validators match normalized values.

## Goals / Non-Goals

- **Goals**: Use `table.headers` lookups in `research.mjs` and `assessment.mjs`; require non-empty name after `human:`; anchor `^B-\d+$` cleanly in `basis.mjs`; strip bullet markers per line in `isNoDissent`.
- **Non-Goals**: Do not reject legacy v4 3-column registers in `assessment.mjs` (`D-ID | claim / judgment | evidence_refs`).

## Decisions

1. **Preserve existing escaping of untouched cells in `updateSourceReadiness`**: Escape the updated `readiness` cell via `escapeMdCell` while keeping unmodified row cells intact.
2. **Require `d-id`, `claim / judgment` (or `claim`), `basis_refs`, `evidence_refs`, `confidence`, `impact`, `status`, `reviewer`, `plan_effect` in `checkSettlement`**: Fails loud on renamed/missing columns and resolves reordered columns cleanly.
3. **Evaluate `jsonIds` vs `allMarkdownIds` when `(allMarkdownIds.size > 0 || table) && jsonIds.size > 0`**: Ensures `basis.json` extras are reported even when all rows in `Basis Items` have malformed IDs like `B-1a`.

## Alternatives

- Re-enforcing fixed column positions in `BASIS.md` / `assessment/DECISIONS.md`: rejected because `gates/sources.mjs` and `digest.mjs` already support reordered headers.

## Risks / Trade-offs

- None; verified green across all 110 ledger/gate/defensive tests.

## Migration Plan

none
