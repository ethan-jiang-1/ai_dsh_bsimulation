# Design

## Context

`packages/bizsim-pack/src/cockpit/studio.mjs` builds the bounded `bizsim-studio/1` payload from `basis/basis.json`, `basis/BASIS.md`, `scenarios/SCENARIOS.md`, and `panel/verdicts/`.

## Goals / Non-Goals

- **Goals**:
  - Populate readable non-empty `basis.items[].label` on canonical 13-column Basis cases while respecting any explicit `label`/`title` metadata when present.
  - Detect Chinese/English delta columns (`delta`, `关键差异`, `差异`, `vs_base`) in `readScenarios` and strip inline Markdown syntax (`**...**`, `__...__`, `` `...` ``, `*...*`) before clipping to `CAPS`.
- **Non-Goals**:
  - Requiring a new column in `BASIS.md` or modifying client React components.

## Decisions

1. **Readable fallback order in `deriveBasisLabel(raw, md, id)`**: Prefer `raw.label ?? raw.title ?? md.label`; when empty, compose a concise plain-text label from `[raw.role, valStr + unit, scope].filter(Boolean)` (or fall back to `id`), stripped of inline Markdown and clipped to 160 chars.
2. **`stripInlineMarkdown` prior to `clip`**: Convert `**text**`, `__text__`, `` `text` ``, and paired `*text*` (and residual standalone `*`) into clean single-spaced plain text before clipping so truncation at 80/180 chars never leaves dangling `**`.

## Alternatives

- Rendering raw Markdown inside every Studio table cell on the client: rejected because truncation inside `studio.mjs` (`180` chars) already slices Markdown delimiters mid-span before data reaches the client.

## Risks / Trade-offs

- Preserves mathematical `*` in formulas only carefully: strip paired `**...**`, `__...__`, `` `...` ``, and `*...*` spans, plus trailing unclosed `*`/`**` artifacts rather than blindly deleting multiplication operators inside formulas.

## Migration Plan

- Pure read-time projection change; zero persisted file format changes.
