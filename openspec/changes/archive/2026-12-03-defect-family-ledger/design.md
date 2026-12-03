# Design

## Context

- Issue: `2026-12-02-defect-family-loop` (`3/3`).
- Touches repository maintenance tooling (`probes/analyze/`, `tools/backlog/`) and repository gate hygiene (`checks/gates/hygiene.mjs`); zero changes to `packages/bizsim-pack/` or `vendor/dsh/`.

## Goals / Non-Goals

- Goal: Make defect families queryable across historical `BUG-337..BUG-424` and future live bug cards via `escape-rate --families`, and promote `censusErrors()` into `verify:fast` via `checks/gates/hygiene.mjs`.
- Non-Goal: No edits to archived bug cards, no new gate module, no second backlog state ledger.

## Decisions

- Store the historical `BUG-337..BUG-424` -> rule-family map in committed `probes/analyze/defect-families.json` and register it in `probes/analyze/README.md` (`doc-maps` rule), letting frontmatter `family` on live cards take precedence over the static map.
- Wire `censusErrors(root)` from `checks/test/lanes.mjs` into `checks/gates/hygiene.mjs::checkHygiene(root)` before the `.git` early return when `checks/test/suite-census.json` or `tests/` exists, keeping minimal non-repo `tempRoot()` fixtures working while catching live drift in both `verify:fast` and isolated unit fixtures.

## Alternatives

- Edit `_backlog/_archive/bugs/BUG-337..424` in place to inject `family:` frontmatter: rejected because archive cards are immutable historical records.
- Create a brand-new `census` gate module: rejected by `2026-12-02-defect-family-loop` non-goals ("不新增 gate 文件").

## Risks / Trade-offs

- Future bug cards keep `family: none` by default until triaged into a family slug; `escape-rate --families` keeps them explicitly visible under `unmapped` rather than guessing.

## Migration Plan

- none
