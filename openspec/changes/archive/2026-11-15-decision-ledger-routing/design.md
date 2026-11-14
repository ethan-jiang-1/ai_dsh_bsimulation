# Design

## Context

The ledger is a single 4-column GFM table (`ID | Decision | Date | Why / where`)
plus a tail section of `- **Dxx** ...` patches. Four consumers parse it by hand:

- `checks/gates/openspec.mjs` matches `^\|\s*D(\d+)\s*\|` for `Approval.decision_id`;
- `checks/openspec/status-audit.mjs` collects every D-id for successor checks;
- `checks/openspec/archive-index.mjs` reverse-matches change names to D-ids;
- `tests/contracts/doc-contract.spec.mjs` asserts one contiguous `D1..Dn` table.

`checks/gates/docs-links.mjs` only knows `#` heading slugs, so it cannot resolve
an `<a id="dN"></a>` row anchor. `tests/contracts/doc-structure.spec.mjs` assumes
the whole file is one table, so two tables would look like interruptions. The
archive is history and is not rewritten; only live carriers move.

## Goals / Non-Goals

- One pure parser: text in, `{active, retired, all, byId}` out, no filesystem.
- One mechanical gate for the shape, size, links, and routing invariants.
- One read: the whole file under the tool-read ceiling, with a hard cap.
- Not a second ledger, a generated copy, or a `notes/` directory.
- Not a rewrite of archived change bodies; their paths may change owners only
  through the live ledger's `Home` link.

## Decisions

1. **The parser lives in the gate module and is imported by every consumer.**
   `parseDecisionLedger(text)` is pure; the gate adds filesystem checks. A
   consumer that needs only ids still uses the same parse, so a table split
   cannot be read two ways.
2. **Two tables, three columns.** `## Active decisions` is
   `| ID | One-line decision | Home |`; `## Superseded / Void` is
   `| ID | Retired decision | Superseded by / Home |`. The `Date` column is
   dropped: no script reads it, and `archive-index.mjs` takes the date from the
   archive directory prefix.
3. **The first cell is the anchor.** `<a id="dN"></a>DN` keeps the row addressable
   from `#dN` and from `Approval.decision_id`. The gate enforces the exact form.
4. **Active means the core constraint still binds.** A whole replacement or a
   void rule moves to `## Superseded / Void`, whose last cell names the
   successor `#dM` (or `void: <reason>`) plus the archive link. A local
   amendment (new pin, new field, closed compatibility window) stays Active with
   the present-tense conclusion only; no `Amended` patch prose survives.
5. **The last cell carries a real home.** Each row has at least one relative
   markdown link that resolves on disk. A row whose rationale is only in an
   archived change links there; a row owned by a current spec/design/guide links
   the shortest current owner. The archive link is never invented.
6. **`openspec.mjs` sees Active only; the audit and index see both tables.**
   A new protected change may not cite a retired decision; history still needs
   to resolve old successor ids.
7. **Numeric order for related ids.** `archive-index.mjs` sorts related Ds by
   number, so `D4` precedes `D115` after the tables are reordered.
8. **The detector enforces the plan's 20,480 hard cap and warns at 15,360.**
   The file must fit one read; the acceptance target is a warning because 139
   mandatory rows with inline home links cannot reach it without dropping
   content. The measured deviation is recorded in `tasks.md`, not hidden by
   widening the gate.

## Alternatives

- Keep one table and add a `Status` column: rejected. The reader still scans
  every row to learn whether it binds, and a fifth column is the exact rendering
  bug this change removes.
- Move the rationale to a second page under `notes/`: rejected by D6. The
  rationale already has an owner in `openspec/changes/archive/<id>/design.md`.
- Widen the cell budget to 400–800 characters: rejected. 139 rows at 500
  characters is still over the read ceiling, and the rationale would drift from
  the current specs a second time.
- Leave the table as-is and only document the shape: rejected. The 46 KB read
  failure and the 40 broken rows are mechanical, not a documentation habit.

## Risks / Trade-offs

- **Long archive paths versus the byte cap.** The median archive link is ~68
  bytes; 139 of them alone approach 9.5 KB. Mitigation: prefer the shortest
  current owner (spec/design/guide), keep the archive link only where it is the
  real home, and measure the result before fixing the cap.
- **Compression loses nuance.** Mitigation: retire only whole constraints, move
  unique negative knowledge to its owner page first, and keep the link to the
  reasoning.
- **Active-only `decision_id` rejects a valid historical citation.** That is the
  intent: a new protected change must cite a live rule. The audit tools still
  resolve both tables for history.
- **A parser change can silently reclassify rows.** Mitigation: the gate's
  negative tests assert each invariant, and the archive index is regenerated and
  diffed.

## Migration Plan

One atomic change: land the parser, gate, consumers, tests, and the rewritten
ledger together. Regenerate `openspec/changes/archive/INDEX.md`; no runtime case
or archived change is migrated.
