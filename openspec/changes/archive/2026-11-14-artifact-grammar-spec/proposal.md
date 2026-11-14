# Proposal: artifact-grammar-spec

## Why

The product ships documents and reads them with 35 gate-local parsing entry
points over a 130-line helper, and the rules only exist as incident case law: a
fenced section was fixed in BUG-068 but a fenced table still satisfies
`sectionTable`, and BUG-072's case-folded header was fixed in one parser while
`topHeaderValue` stayed case-sensitive. The 2026-11-14 kill-rate audit survives
exactly those two mutants on the full suite.

## 可观察断言

- 入口: `openspec/specs/run-gates/spec.md` (normative requirement) and the new
  `docs/design/` grammar document (rules `G1`–`G20` with the incident each one
  retires)
- 看到: every structural rule a gate relies on has one stated rule id, one
  example of the failure it prevents, and a pointer to the existing requirement
  it refines; `pnpm openspec:check` passes with the delta merged
- 反例: delete the table rule (`G9`) from the design and the delta — the corpus
  change then has no rule id to key `sectionTable`'s negative cases on, and a
  review can name the missing id

## What Changes

- `openspec/specs/run-gates/spec.md` gains one requirement: the artifact grammar
  is one contract, read through rule ids; a document that violates a rule fails
  the gate naming the id.
- The existing fenced-text requirement is generalised from sections to every
  structural read (sections, tables, key lines) and every gate.
- `docs/design/` gains the grammar document: 20 rules over blocks, fences,
  sections, tables, key lines, encoding, path identity, and transactional
  writes, each mapped to the incident it retires and the requirement it refines.
- 明确不做：no parser code (that is `document-ast`); no corpus (that is
  `grammar-corpus`); no rewrite of the 14 existing requirements — they are
  annotated as derived from a rule.

## Capabilities

### New Capabilities

- none: the grammar is read by gates that live in `run-gates`.

### Modified Capabilities

- `run-gates`: one added requirement for the grammar contract; the fenced-text
  requirement is modified to cover tables and key lines.

## Impact

- Owner files: `openspec/specs/run-gates/spec.md`,
  `docs/design/` (new grammar document), `docs/00-index.md` if it lists design
  docs.
- Compatibility: no behavior change in this change; documents that pass today
  still pass. The grammar states the rules the parser will enforce next.
- Acceptance: `pnpm openspec:check` passes with the delta; the design carries
  `G1`–`G20`; every one of the 14 structure/format requirements is mapped to a
  rule or marked as case law.

## Decomposition

- source_issue: `2026-11-14-artifact-grammar`
- change_count: 3
- this_change: 1/3
- carried_issues: none
- why_this_many: the norm, the executor, and the sampler are three owners; a
  missing layer brings case law back.
- not_split_because: the rule ids written here are the keys the parser and the
  corpus use; splitting them forks the vocabulary.
- landing_order: `artifact-grammar-spec` → `document-ast` → `grammar-corpus`

## Change Focus

- primary owner: `openspec/specs/run-gates/spec.md`
- seam: gate
- bounded question: which rules does a gate rely on when it reads a document,
  and where is each one written once?
- adjacent contracts: the 14 structure/format requirements; `docs/testing.md`
  evidence lanes.
- evidence seam: `pnpm openspec:check` plus review; the corpus change turns each
  rule into a document.
- not in scope: parser code, corpus documents, identity and write behavior.
- triggered policies: none: contract change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-gates/spec.md` + the grammar design document
- discovery entry: the spec requirement and the design's rule table
- earliest capture layer: the delta spec
