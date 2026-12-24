# Design

## Context

Deterministic software plane: repo closeout receipts, backlog proof tools, and archive/closeout reporting. No DSH plugin plane.

- Checked rejected: R-049, R-050, R-053, R-061, R-001. None reopened. R-051 keeps `tools/` as operate.

## Goals / Non-Goals

Goals: land AC1–AC6 on the issue card.

Non-goals: git-ref live cards; wave-closeout gate; sole closeout entry; 8–15 hard cap; product spec deltas.

## Decisions

1. **Receipt keys.** Keep `codeDigest` as the receipt slot. Keep `docsDigest` covering `docs/`, `openspec/`, `_backlog/`, `_dist/`, and root `*.md` for `verify*`, `test`, `test:coverage`, and `test:checks`. Add `proseDigest` covering `docs/`, `openspec/`, `_dist/`, and root `*.md`, excluding `_backlog/`. Key `test:spec`, `test:e2e`, `test:docs`, and `doc-maps` with `proseDigest`. `test:e2e` stays off the code-only set; `test:spec` stays off a docs-only key. `CI` / `--no-cache` still bypass.
2. **Reverse patch.** Keep the static fence. Add `pnpm backlog:reverse-patch <id> --write` to refresh the card fence in place. Defer git-ref live cards.
3. **Closeout entry.** Both entries stay legal. Print `skippedCarried` on archive/closeout stdout so a non-empty skip list cannot be read as all closed. Do not inherit the primary note.
4. **prove-red batch.** Identical patch text shares one apply; each card still runs its own named test for RED, then the clean tree for GREEN. Different patches on the same file stay serial. `--write-cards` writes a `extractBugProveRedNote`-valid mutation line.
5. **Wave closeout / split.** Do not change `closeoutLaneEvidenceErrors` or lane-router. Document per-change pack lanes and contract-family splits; 8–15 stays a heuristic.

## Alternatives

- Key every full command on `docsDigest`: keeps `_backlog` punches on `test:spec` / `test:e2e`.
- Make `test:e2e` code-only: e2e reads `openspec/` and `docs/`.
- Replace live fences with git refs now: today's reader, prove-red, and archive gate do not accept ref-only cards.
- Fail archive when `skippedCarried` is non-empty: current contract skips those cards; visibility is the AC.
- Promote to openspec/rejected/: no (local closeout tooling; existing R-049/R-050/R-053/R-061 already cover the floors)

## Risks / Trade-offs

- Old receipts miss after the key split until re-recorded.
- `--write-cards` mutates live cards; archived cards stay frozen (R-050).
- Bucketed apply must still reset between different patches.

## Migration Plan

none: receipt files are local cache; next closeout re-records.

## Open Questions

none
