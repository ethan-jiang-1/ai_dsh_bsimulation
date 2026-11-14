# Design

## Context

`artifact-grammar-spec` wrote twenty rules and one requirement. Nothing executes
them: `md.mjs` is a 130-line helper, six modules parse the same row registers
with their own `| … |` scanners, and the gates answer structural questions from
raw lines. The parser is the missing layer between the norm and the gates.

## Goals / Non-Goals

**Goals.** One parse, one AST, one set of queries; a grammar violation fails the
read naming the rule id; a gate cannot re-derive structure without a red gate.

**Non-Goals.** A general Markdown implementation; changing the document formats;
a behavior change beyond "malformed documents now fail".

## Decisions

**D1. Issues are scoped.** `G8` (duplicate heading), `G11` (row width), `G12`
(delimiter), `G13` (second table), and `G15` (duplicate header key) fail the read
that touches their scope; `G4` (unclosed fence) fails the whole document. A
malformed table under one heading must not block reading another heading — the
first implementation threw every issue on every read, and the basis gate's
`## Decision brief` table blocked the `## Basis Items` read. Scoping is the API:
`findSection` throws `G8`, `tableOf` throws the section's table issue.

**D2. Throw, and let the dispatcher name it.** `GrammarError` carries `rule`; a
gate read throws, `runGate` catches and reports `${rule}: ${message}` instead of
`gate crashed:`. One seam, every gate.

**D3. The facade keeps its 16 consumers.** `md.mjs` keeps `hasSection`,
`hasLine`, `sectionBody`, `sectionTable`, `topHeaderValue`, `headerValue` with
the old signatures and delegates. Only the gates that re-derived tables or keys
were touched; the rest got the grammar for free.

**D4. Row registers are a query, not a regex.** `registerRows(doc, /^D-\\d+$/)`
replaces six scanners. A lone `| DEC-… |` line with no header is **not** a table
(G10); the six fixtures that wrote one were repaired, not tolerated. The old
line-scanners made the test corpus encode invalid documents; the parser exposed
them.

**D5. The lint scans gate sources, not all code.** `document-only` reads
`src/lib/gates/*.mjs` for a table-row/heading/key-line re-derivation and for
`has()` with a structural needle. Iterating a section body's lines for content
is allowed: the grammar already scoped it.

## Alternatives

- **Strip fences before every gate.** Rejected: it hides the distinction and
  loses the rule id; the parser marks them.
- **Tolerate a lone row as a one-row table.** Rejected: it keeps the tolerance
  that produced the defect; the fixtures were wrong, not the documents.
- **Throw every issue on every read.** Rejected after the first run: it coupled
  unrelated sections (see D1) and made a positive basis test fail.
- **A full Markdown parser dependency.** Rejected: the product uses a subset, and
  the AST must carry rule ids, which a generic parser does not.

## Risks / Trade-offs

- **Error messages change.** Tests that asserted gate-specific wording were
  updated to the rule id; the CLI now speaks one vocabulary.
- **A legacy run bundle with a malformed table now fails a gate.** That is the
  intended fail-closed behavior; the corpus (3/3) will show whether real bundles
  trip it.
- **The lint can false-positive on a comment.** The patterns require code shapes
  (`startsWith('|')`, `/^##\s/`, `has(…, '## ')`); a comment is allowed to
  mention them, and the empty allowlist is the review's evidence.

## Migration Plan

No data migration. Land the parser and the facade, migrate the six register
readers and `panel`, add the gate, repair the six fixtures, then run the spec and
all-lane suites. The corpus and the kill-rate baseline land in `grammar-corpus`.
