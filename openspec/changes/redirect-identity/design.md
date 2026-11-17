# Design

## Context

The redirect ledger exists for one reader: someone following an archived change or card
to a path that no longer exists. Its contract sentence is "read the old path, look it
up, open the new one" ([docs/surface-redirects.md](../../../docs/surface-redirects.md)).
The gate implemented existence: `from` is gone, `to` is here. Two live consequences
followed (BUG-101):

1. any existing path passed, so `dev/` could point at `tools/README.md`;
2. the `status-audit` row pointed at a module whose header says it has no CLI — a
   reader gets a non-runnable replacement for a retired CLI.

The fixture's own `targetOf()` also encoded the hole: it wrote a flat
`moved/<prefix-with-slashes>` file for every row, so a directory row was satisfied by a
file and a file row by a differently named file.

## Goals / Non-Goals

- Goal: a directory row names a directory; a file row names a file with the same
  basename; a row that changes the name is a declared replacement naming a live
  `pnpm <script>`.
- Goal: the live ledger is honest — the retired CLI's row tells the reader the command
  that does the work now.
- Non-goal: prove the target's *content* identity. The gate is structural; a reviewer
  checks a move's content, and the ledger is prose. Documented as a limit.
- Non-goal: verify against git's rename map. The 2026-11-16 migration used `git mv`
  (R-records), but the 2026-11-17 placements are add/delete, content changed during
  moves, and `git log -M -- <path>` does not reliably surface a rename per row. A
  gate that depends on that history would be flaky and could not run on a fixture.
- Non-goal: a third ledger column. The note rides in the current-path cell; the table
  shape and `splitLedgerRow` stay as they are.

## Decisions

1. **Parse the target as path + note.** The current-path cell keeps its backticked
   path; anything after it is the note. Existing rows are unchanged (their cells are a
   bare path), so the ledger stays a two-column lookup.
2. **Type first.** A directory row (`from` ends with `/`) needs a directory; a file row
   needs a regular file. This is the cheapest identity proof and it catches the reported
   falsifier (`dev/` → `tools/README.md`).
3. **Name second.** A file row's target must keep the retired file's basename. Six
   `checks/release/*.mjs` library rows stay valid (the library moved with its name);
   `tools/openspec/<status-audit>.mjs` does not, which is the point — it was replaced,
   not moved.
4. **A replacement declares itself and its successor.** If the note contains
   `retired`/`replaced`, the row must name a backticked `pnpm <script>` and
   `package.json` must define that script. This makes the one legitimate rename
   visible to the reader, and the check is live (a deleted script goes red).
5. **Keep the two existing checks and the prefix agreement.** `from` gone, `to` exists,
   `RETIRED_PREFIXES` ↔ rows bidirectional. No row type is exempt from them.
6. **The ledger's prose states the rule** where a reader meets it ("How this stays
   true"), and the status-audit row carries the successor command, so this change does
   not need a new page.

## Alternatives

- **Add a `kind` column (`move | replace`) to the table.** Rejected: it changes the
  ledger shape and every row for one row's benefit; a note in the current-path cell
  carries the same information and reads better.
- **Require a shebang target for an entry row.** Rejected: the six library rows are
  real moves of libraries; requiring an entry would force them into a different form
  (a directory) and lose the file-level answer the reader wants.
- **Require `to` to equal the git rename destination.** Rejected (see Non-Goals): the
  history is not uniform, and the check would be untestable on a fixture.
- **Add a content hash to each row.** Rejected: a second source of truth for a lookup
  table, and it would rot the moment the target is edited for an unrelated reason.

## Risks / Trade-offs

- A wrong-but-same-name file in another directory still passes. The gate proves type,
  basename and existence — not "this is the same file"; a reviewer confirms the move.
  This limit is stated in `docs/surface-redirects.md` so it is not mistaken for proof.
- The replacement marker is a convention, not a type system: a row could declare
  `retired` and name an unrelated live script. The command makes the claim readable;
  review is the guard, as with every ledger row.
- The fixture rewrite touches every row's target; the test that a retired path must
  stay gone and the prefix agreement are unchanged, so a real regression still bites.

## Migration Plan

No migration. Land the fixture and the new negatives red, implement type/name/parse,
rewrite the status-audit row, keep the real ledger green, record the card's reverse
patch, and archive with the card.
