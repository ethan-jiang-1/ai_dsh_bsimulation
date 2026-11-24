# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-250` | `assessment/DECISION.json` carries `against.dissent: [null]` or `against.red_team: ["x"]` | `validateBrief` returns `{ errors: [] }`; `renderBriefText` / `writeBrief` / `bsim brief` throw `TypeError: Cannot read properties of null`; cockpit `briefDocument` throws on `item.lens` | `tests/lib/gates/brief.e2e.mjs :: validateBrief and checkBrief reject non-object items in against.dissent and against.red_team` |
| `BUG-251` | ASSESSMENT/FINAL mentions the marker inside inline code or a comment; or a `change[]` cell contains a pipe or a newline | `writeBrief` overwrites the prose around the mention; `writeBrief` writes a `G11`-illegal table and `checkBrief` throws a raw `GrammarError` | `tests/lib/gates/brief.e2e.mjs :: writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief` |

## Context

`brief-core.mjs` validates `crux`, `change`, and `gaps` element-by-element but validated `against` only by array length. `brief-render.mjs` located the region with a raw `indexOf` and rendered table cells by interpolation. The gates called `readRegion`/`regionDigest` outside any `try`, so a `G21`/`G4`/`G11` document escaped `checkBrief`/`checkFinal` as an exception — a violation of CHARTER §3 ("a gate returns data, never a raw fs exception").

## Goals / Non-Goals

- Goals: make the accepted brief renderable, make the written artifact grammar-legal, make the marker structural, and make both gates total functions.
- Non-Goals: no Markdown engine, no `brief_digest` change, no new brief fields.

## Decisions

- Validator-side rejection is the contract; the renderer's own `objectRows` filter is defence in depth for already-authored artifacts (the cockpit still renders a degraded brief rather than crashing).
- `readRegion` treats the marker as structure: a standalone line, never fenced, never inside an open comment. "Is a comment open here" is answered by re-running the parser's own `scanStructure` over the prefix instead of re-implementing quoting; `scanStructure` is exported from the grammar owner for that purpose.
- `renderChange` escapes backslash first, then the pipe, then folds CR/LF — in that order the escape survives `splitRow`'s odd-run rule.
- Both gates catch `GrammarError` at the region read and push `"<label>: <message>"`, keeping every other error row.

## Alternatives

- Defensive-only renderer (no validator change): rejected — it would let an unusable brief stay `ready_with_gaps`, which is the real defect.
- A dedicated sentinel-line format for the marker: rejected — it changes the artifact contract for a defect that is about *where* the existing marker is read.
- Escaping with HTML entities instead of a backslash: rejected — `splitRow` already implements the G10 escape rule, so a second dialect would be a second grammar.

## Risks / Trade-offs

- A document that relied on an inline-code mention being treated as the region start now has no region; that is the bug being fixed, and `writeBrief` already refuses a missing marker.
- Escaping changes the rendered bytes for a cell containing a pipe; the digest covers the brief JSON, not the rendered cell text, so digests stay stable.

## Migration Plan

- None: the writer emits standalone markers, and no case format changes.
