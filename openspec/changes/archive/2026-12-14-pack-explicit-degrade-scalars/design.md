# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-742 | `DECISION.json` is `{}`, carries an illegal enum, or a `TBD`; a scalar starts with `# `, `> `, or `- ` | `degraded: false` and an injected heading/bullet | `tests/lib/delivery/pack.e2e.ts :: renderDecisionPack sets degraded=true with errors on incomplete/invalid DECISION.json and strips leading Markdown block markers from scalars` |

## Context

- Deterministic software plane: `renderDecisionPack` (`src/lib/pack.ts`) reads the brief, validates it, folds every string, and renders one page; `bsim pack` exposes it.
- `validateBrief` already returns every reason a brief is not clean; the renderer filtered them to the `single line` class.
- `scalar()` folded CR/LF only. A leading block marker only behaves as structure when followed by whitespace, so `>50%` is a comparison and `> Injected` is a quote.
- Checked rejected: `R-024` (structured parsing), `R-025` (typed read results); no route reopens.

## Goals / Non-Goals

- Goals:
  - Any brief the gate rejects renders with `degraded: true` and the reasons named; the page still renders.
  - A rendered scalar never starts a heading, quote, bullet, ordered-list item, or fence.
- Non-Goals:
  - Changing the brief schema or adding validation; changing the appendices; rewriting a scalar's interior.

## Decisions

1. **`degraded = invalid.errors.length > 0` and `errors` carries them all** — the renderer already had the verdict; keeping a subset was the defect.
2. **`BLOCK_PREFIX` requires whitespace after the marker** (`#`+space, `> `, `-`/`*`/`+`+space, `N.`/`N)`+space, backtick fence), stripped repeatedly so `- # x` cannot leak either; `>50%` and `-10%` stay literal.
3. **The fixture authors a gate-valid brief** (its `instrument`, `gaps[].impact/route_kind`, `change[].effect_kind`, `provenance` were incomplete). Tests that deliberately mutate it assert `degraded: true` — the honest verdict for the state they build.

## Alternatives

- Degrade only on "structural" errors: rejected — it rebuilds the same hand-kept error subset.
- Escape block markers instead of stripping: rejected — the page's own row labels already start with `- `; an escaped value would read as literal Markdown noise.
- Leave the fixture thin and assert `degraded: false`: rejected — that is the bug the card reports.
- Promote to openspec/rejected/: no (R-024/R-025 already own structured parsing and typed read results)

## Risks / Trade-offs

- A case whose brief is invalid now says so in `--json` (`degraded: true`) where it used to look clean; consumers that treated `degraded` as "pack failed" must read `errors`.
- A scalar that legitimately starts with `- ` is stripped; the accepted cost is documented in the card's boundary (comparison signs are preserved).

## Migration Plan

none: no artifact or state shape changes.

## Open Questions

none
