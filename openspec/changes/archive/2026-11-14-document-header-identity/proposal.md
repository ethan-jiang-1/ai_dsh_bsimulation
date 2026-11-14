# Proposal: document-header-identity

## Why

Two document-identity readers use looser scopes than the documents define:

- the final gate reads `outcome_kind` from anywhere in FINAL, so a copy inside
  `## Open gaps` satisfies the identity field
  ([`BUG-069`](../../../_backlog/bugs/BUG-069-final-outcome-header-anywhere.md));
- the v2 Basis digest finds the `readiness` column only with an exact lowercase
  header, while the sources gate accepts any case, so a `Readiness` header run
  passes the gate but its readiness flip moves the digest
  ([`BUG-072`](../../../_backlog/bugs/BUG-072-digest-readiness-header-case.md)).

Both are one contract question: which text is the document's identity, and how
is a header name compared?

## 可观察断言

- 入口: `bsim check --gate final` with an outcome line moved into a section; `bsim digest` on a v2 run whose Sources header is `Readiness`.
- 看到: the final gate fails without a top-block outcome; the v2 digest is stable across a readiness flip with a mixed-case header.
- 反例: restore `headerValue` for outcome or `cells.indexOf('readiness')`; the two new tests go red.

## What Changes

- `md.mjs` gains `topHeaderValue`, which reads only header lines before the first real `##` heading and outside fences; the final gate uses it for `outcome_kind`.
- `canonicalBasisText` compares the sources header name after trim/lowercase, matching `sectionTable`'s header semantics.
- 明确不做：changing the FINAL section list, changing v1 digest positions, or making every header top-scoped.

## Capabilities

### New Capabilities

- none: `decision-brief` owns FINAL identity; `simulation-basis` owns the Basis digest.

### Modified Capabilities

- `decision-brief`: the FINAL outcome field lives in the top identity block.
- `simulation-basis`: the v2 digest compares the readiness header case-insensitively.

## Impact

- Owner files: `src/lib/md.mjs`, `src/lib/gates/final.mjs`, `src/lib/digest.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/sources.spec.mjs`.
- Compatibility: a top-block outcome and a canonical header behave as before; a section-body outcome and a mixed-case header now follow the contract.
- Acceptance: two red-first tests; `pnpm test`, `pnpm verify:fast`, `prove-red` for BUG-069/072.

## Decomposition

- source_issue: `BUG-069-final-outcome-header-anywhere`
- change_count: 1
- this_change: none
- carried_issues: `BUG-072-digest-readiness-header-case`
- why_this_many: one header-scope/normalization seam across the two documents.
- not_split_because: both fixes live in the same `md.mjs`/header-reader seam; splitting them would duplicate the identity rule.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `decision-brief` + `simulation-basis`
- seam: gate
- bounded question: What counts as a document header, and how is its name compared?
- adjacent contracts: FINAL template, sources gate header parsing.
- evidence seam: one final-gate test and one digest test, both negative.
- not in scope: the final section list, v1 digest, other header call sites.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `topHeaderValue` in `src/lib/md.mjs`; header normalization in `canonicalBasisText`
- discovery entry: `bsim check --gate final`, `bsim digest`
- earliest capture layer: the gate/digest reader
