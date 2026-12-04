# Design: fix-research-markdown-table-escaping

## Context

`packages/bizsim-pack/src/lib/research.mjs` (deterministic software plane) writes `research/RESEARCH_PLAN.md`, `research/RESULTS.md`, and `basis/BASIS.md ## Sources` rows read back by `parseDocument` (`packages/bizsim-pack/src/lib/document.mjs`). Conforms to `run/protocol::Public research runs only from an approved frozen batch with provenance`.

## Goals / Non-Goals

- Goals: Escape `|` (`\|`) and flatten `\r`/`\n` (` `) across all cells written by `writePlan`, `writeResults`, and `sourceRow` so generated tables satisfy G10/G11/G12.
- Non-Goals: Changing JSON payload contents or changing `ledger.mjs` exported API.

## Decisions

- Extract `escapeMdCell(value)` (`String(value ?? '').replaceAll('|', '\\|').replaceAll(/[\r\n]+/g, ' ')`) and `tableRow(cells)` inside `packages/bizsim-pack/src/lib/research.mjs`, using them in `writePlan`, `writeResults`, and `sourceRow`. (`updateSourceReadiness` re-serializes cells already parsed by `splitRow`, which keeps `\|`, so it does not double-escape.)

## Alternatives

- Re-exporting `cell` from `ledger.mjs`: unnecessary public surface expansion on a curated module (`tests/contracts/module-surface.spec.mjs`).

## Risks / Trade-offs

- Flattening newlines with spaces mirrors `ledger.mjs` and `brief-render.mjs`; multi-line notes collapse onto one readable table row without changing raw JSON files.

## Migration Plan

`none`
