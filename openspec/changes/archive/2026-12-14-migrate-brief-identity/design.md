# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-746 | `bsim migrate-case` on a reviewed case with a filled panel | the copy's `panel/brief.md` names the source run id and fails `--gate panel` | `tests/cli/commands.spec.ts :: bsim migrate-case updates panel/brief.md Run identity so migrated reviewed case passes --gate panel` |

## Context

- `migrate-case` stages a copy, transfers the state identity, and regenerates the kernel files; `panel/brief.md` is part of the copied tree.
- The panel gate reads `- Run:` case-insensitively through `labeledLines`; a rewrite with a case-sensitive regex misses a legal spelling.
- A fenced block in the brief may show an example label; it is not the binding.
- Checked rejected: `R-024`/`R-025` (contained case I/O); no route reopens.

## Goals / Non-Goals

- Goals: the copy's brief binds to its own `run_id`; the source stays byte-identical; a case without a brief is unchanged.
- Non-Goals: rewriting any other brief field, changing the panel gate, or touching export/import.

## Decisions

1. **Rewrite only the label line, through `writeAtomic`**, after `assertContainedPath`-backed reads (`caseFiles`), so the copy's other bytes are untouched.
2. **Match case-insensitively and outside fences**, mirroring the gate's grammar; a lower-case `- run:` is a legal binding.
3. **No brief, no write**: a missing `panel/brief.md` is not created.

## Alternatives

- Regenerate the whole brief: rejected — it is the frozen panel input.
- Rewrite every `- Run:` occurrence including fenced examples: rejected — a fenced example is prose.
- Promote to openspec/rejected/: no (R-024/R-025 already own contained case I/O and the atomic write channel)

## Risks / Trade-offs

- A brief with two binding lines gets both rewritten to the same id, which is the only consistent outcome.
- Promote to openspec/rejected/: no (R-024/R-025 already own contained case I/O)

## Migration Plan

none: an already-migrated case keeps its stale line until re-migrated, and the panel gate names it.

## Open Questions

none
