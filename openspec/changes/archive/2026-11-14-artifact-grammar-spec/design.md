# Design

## Context

The gates read the same documents with 35 local parsing entry points over a
130-line helper; the structural rules exist only as incident case law. The
2026-11-14 kill-rate audit left two mutants alive on the full suite — a fenced
table still passes `sectionTable`, and a differently-cased key still misses
`topHeaderValue` — which is the same incident fixed at one construction instead
of at the rule. A parser (change 2/3) cannot be written against a rule set that
does not exist, and a corpus (3/3) cannot key cases without rule ids.

## Goals / Non-Goals

**Goals.** One rule set with stable ids; one normative sentence in the spec that
points at it; the historical requirements mapped to it or marked as case law.

**Non-Goals.** Parser code; corpus documents; rewriting the 14 requirements;
changing product behavior.

## Decisions

**D1. Rules, not requirements.** The spec carries one requirement ("the grammar
is one contract"); the rules live in `docs/design/85-artifact-grammar.md` with
ids `G1`–`G20`. A rule per requirement would add 20 requirements to `run-gates`
and break the 4-requirement delta envelope; an id per rule gives the parser and
the corpus a stable key without bloating the spec.

**D2. The fenced-text requirement is modified, not duplicated.** A second
requirement saying "fences do not count" would create two authorities for the
same rule. The existing one is generalised to sections, tables, and key lines.

**D3. Every rule names its executor.** The parser executes `G1`–`G16`; the
identity layer executes `G17`–`G18`; the write layer executes `G19`–`G20`. A rule
whose executor is unclear is not a rule yet.

**D4. Case law is kept and labelled.** The 14 existing requirements are mapped
in a table: derived, or named as case law with a reason. Deleting history would
lose the incidents that produced the rules; leaving it unlabelled would keep the
case-law factory running.

## Alternatives

- **Write only the design doc, skip the spec.** Rejected: `specs/` is the
  authority; a gate change that cites a design page without a requirement has no
  normative anchor.
- **One requirement per rule.** Rejected: delta envelope and reviewability; also
  a rule is not a behavior scenario.
- **Put the grammar in `docs/testing.md`.** Rejected: that page chooses
  evidence, it does not define the document language.

## Risks / Trade-offs

- **Rule ids become a vocabulary to maintain.** Mitigated by giving the parser
  and the corpus the same ids and by the review question in §9: a new
  requirement is a rule or it must justify being case law.
- **The grammar may not match legacy documents.** The rules are stated from the
  current parser's behavior where it is correct, and the limits section names
  what is out of scope; the corpus (3/3) will catch a mismatch.
- **A design page can drift from the spec.** The spec names the page and the
  page names the requirement; the corpus tests key off ids, so a drifted rule
  loses its samples.

## Migration Plan

No data migration and no parser change in this change. Land the design page and
the delta, run `openspec:check` with the delta merged, then `document-ast`
implements `G1`–`G16` and `grammar-corpus` samples every rule.
