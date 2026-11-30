# Artifact grammar

> Read when: you read or write a case artifact, or you change a gate that
> inspects one. The normative requirement is in
> [run/gates](../../openspec/specs/run/gates/spec.md); this page is the detail it
> points at.

## 1. Why one grammar

A case is a set of Markdown documents (`GOAL.md`, `CURRENT.md`, `BASIS.md`,
`ASSESSMENT.md`, `FINAL.md`, `PLAN.md`, `PANEL.md`, the brief, the ledger, the
sources and scenario tables). The product reads them to decide whether a run may
advance. Before this page, each gate interpreted them its own way: 35 parsing
entry points over a 130-line helper, and the rules existed only as incident case
law. Two surviving mutants on 2026-11-14 — a fenced table still satisfied
`sectionTable`, and a differently-cased key still missed `topHeaderValue` — are
the same two incidents fixed at one construction instead of at the rule.

The grammar is written once. A gate reads through it and names the rule id it
applied. A rule violation is a gate failure, never a silent skip.

## 2. Document model

| Id | Rule | Why / incident |
|---|---|---|
| G1 | A document is UTF-8. A leading BOM is ignored. | A BOM once hid a header from a `^`-anchored match. |
| G2 | `CRLF` and `LF` are equivalent. A lone `CR` is a line break. | Windows-authored documents must read the same. |
| G3 | A document is a sequence of blocks; a blank line separates blocks. Blocks are: heading, fenced code, table, list, paragraph. | Gives one vocabulary for "where am I". |
| G4 | A fence opens with ```` ``` ```` or `~~~` (three or more), may carry an info string, and closes with the same character and at least the opening length. An unclosed fence runs to end of document and makes the document malformed. | Failing closed beats reading an example as content. |
| G5 | Headings are ATX only: `#`…`######`, optional trailing `#`s trimmed. Setext headings are not part of the grammar. | The product writes ATX; accepting setext would invent a second dialect. |
| G6 | A section is a heading of level 2–6 outside a fence. Its body runs to the next heading of level ≤ its own, including a level-1 heading. A level-1 heading is the document title, not a section. | One definition every gate shares. |

## 3. Sections

| Id | Rule | Why / incident |
|---|---|---|
| G7 | Section lookup normalises the heading: trim, collapse internal whitespace, compare case-insensitively, at the requested level. A required `##` section is not satisfied by `###`. | `## Readiness summary` and `## readiness  summary` are the same section; a deeper heading is a different section (BUG-183). |
| G8 | Two sibling headings with the same normalised text are ambiguous: any read of that section fails naming `G8`. | BUG-068's duplicate-posture hole. |
| G9 | Fenced content is not structure: a heading, table row, or key line inside a fence never satisfies a structural read, in any gate. Single-pass precedence holds: an HTML comment opener inside an open fence is ignored. | BUG-068, and the surviving fenced-table mutant. |
| G21 | An HTML comment region (`<!-- … -->`) is invisible: a heading, table row, or key line inside it never satisfies a structural read. Exact-length inline code spans hide `<!--` and `-->`, and a fence opener inside an open comment is ignored. An unclosed comment makes the document malformed. | A commented-out block was read as content (BUG-164/182). |

## 4. Tables

| Id | Rule | Why / incident |
|---|---|---|
| G10 | A table is a header row, a delimiter row, and zero or more body rows. Rows are contiguous lines whose trimmed form starts with `\|`; a leading pipe is required and a trailing pipe is optional. Cells split on unescaped `\|`; escaped `\\\|` and pipes inside exact-length inline code spans are content. | One splitter, not one per gate. |
| G11 | Every row has the same cell count as the header. A mismatch makes the document malformed and a read fails naming `G11`. | Silent row truncation turned a missing column into a pass. |
| G12 | The delimiter row is cells of optional spaces, at least one `-`, and an optional `:` at either edge. Anything else is not a table. | Prevents a data row being read as the delimiter. |
| G13 | A section holds at most one table. A second table is malformed and a read fails naming `G13`. | BUG-065 family: reading the first of two tables hides a contradiction. |

## 5. Key lines

| Id | Rule | Why / incident |
|---|---|---|
| G14 | A key line is `- key: value` or `* key: value` (or top-level `key: value` before the first section), optionally indented; the key is `[A-Za-z_][A-Za-z0-9_-]*`; the value is trimmed. | One scanner for `- phase:`, `- outcome_kind:`, and `validation_verdict:`. |
| G15 | Keys compare case-insensitively. Two key lines with the same normalised key in one scope are malformed and a read fails naming `G15`. | BUG-072's case-folded header, generalised. |
| G16 | A key line belongs to its enclosing section; lines before the first section are the document header. A header read stops at the first heading, and fails naming `G16` if the requested header key appears inside a section body instead. | Prevents a body key being read as the document header. |

## 6. Paths and identity

| Id | Rule | Why / incident |
|---|---|---|
| G17 | A path written in a document is relative to the case root, or absolute. Either way it must resolve **inside** the case root; containment is decided on path segments after canonicalisation, never by string prefix. | BUG-073 (run-set root), BUG-074 (cross-workspace same name), and the sibling-prefix mutant. |
| G18 | A referenced path is resolved through `realpath` before the containment check. A symlink that leaves the case root fails with the rule id. | BUG-071. |

These two rules are executed by the identity layer (`src/lib/paths.mjs` and
`src/lib/present-receipt.mjs`), surfacing `G17` and `G18` directly.

## 7. Writes

| Id | Rule | Why / incident |
|---|---|---|
| G19 | A single-document write is atomic: write a sibling temp file, then rename. A failure leaves the previous content intact, removes any temp file, and fails naming `G19`. | BUG-070. |
| G20 | A multi-document write is transactional: every document commits or none does. A failure restores the originals, removes temps, and fails naming `G20`. | BUG-070's cross-file variant. |

Executed by the shared write layer (`src/lib/write.mjs`); callers write case
documents through it rather than duplicating ad-hoc temp/rename loops.

## 8. How a gate reads

1. Parse once (`document.mjs`), then query: `sections`, `table(section)`,
   `keys(scope)`, `header(key)`.
2. A structural fact comes from the parsed document, never from a substring of
   the raw text.
3. A grammar violation is a gate error naming the rule id (`G4`, `G8`, `G11`,
   `G12`, `G13`, `G15`, `G16`, `G17`, `G18`, `G19`, `G20`, `G21`).
4. A gate never re-implements a rule. If it needs a new one, the rule is added
   here first and the parser learns it; then every caller gets it.
5. The rule is sampled by the `tests/fixtures/grammar/` corpus (invalid
   documents per gate, plus runtime entries for the write/containment rules) and
   the assets are measured by `pnpm test:mutants`; a survivor there is an asset
   hole, not a reason to weaken the rule.

## 9. Rule → requirement map

The structure/format requirements below in `openspec/specs/` are historical case
law. Each one either follows from a rule here, or stays as an exception.

| Requirement (capability) | Status |
|---|---|
| Artifact grammar parses document structure fail-closed (run/gates) | Derived: G1–G16, G21; unified fail-closed channel |
| Closed runs publish only after present via log or portable receipt (run/evidence) | Derived: G17, G18 |
| Trace projection identifies Lead preset and child sessions with portable paths (run/evidence) | Derived: G17 |
| One workspace resolver separates workspace roots from run sets (platform/deployment) | Derived: G16, G17 |
| The brief writer commits all documents or none (artifacts/decision-brief) | Derived: G19, G20 |
| Evidence and PEV bind the active iteration and Basis digest (run/evidence) | Case law: semantic, not lexical |
| A run's identity record is write-once (run/lifecycle) | Case law: semantic |
| Case entry and discovery are relocatable outside DSH-owned roots (run/lifecycle) | Case law: semantic |
| Brief rendering is deterministic, grammar-safe, and normalized (artifacts/decision-brief) | Case law: semantic |
| v8 runs keep phase-aware structure without brief artifacts (run/legacy) | Case law: legacy |
| v7 runs keep their 19-file structure gate and root shims (run/legacy) | Case law: legacy |
| Pack identity records behavior and assets separately as one tuple (platform/distribution) | Case law: not a document rule |

Review question for a new requirement: **is it a rule here, or is it case law?**
A rule is added here and implemented once; case law must say why it cannot be.

## 10. Limits

Out of scope, deliberately: nested fences of the same character, HTML blocks
other than comments, setext headings, reference-style links, tabs as list indentation, and
right-to-left text handling. An unclosed fence fails closed (`G4`); nested
fences are read as one fence. If a document needs one of these, that is a
grammar change, not a gate-local workaround.

## See also

- [data-and-storage](data-and-storage.md) — what a case stores, row by row
- [testing](../engineering/testing.md) — which lane proves which rule
- [evaluation](../engineering/evaluation.md) — evidence classes
