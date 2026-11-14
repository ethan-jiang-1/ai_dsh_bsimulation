# Proposal: document-ast

## Why

The grammar landed as a norm (`artifact-grammar-spec`), but nothing executes it:
the gates still read Markdown with 35 local parsing entry points, six of them
parsing the same row registers (`D-*`, `B-*`, `DEC-*`) with hand-written
`| … |` scanners, and `posture`/`panel` re-implement headings. The 2026-11-14
audit's two surviving mutants (a fenced table, a differently-cased key) are the
same rule at one construction. Until one parser executes the rules, the norm is
another document nobody reads.

## 可观察断言

- 入口: `bsim check --gate final|assessment|sources|frame|scenario` on a run
  bundle whose document carries a fenced table, a duplicate heading, a short
  row, or a differently-cased key
- 看到: the gate fails with the rule id (`G4`, `G8`, `G11`, `G13`, `G15`) and the
  message names the section; a valid document still passes
- 反例: reintroduce `line.trim().startsWith('|')` in any gate; the
  `document-only` gate fails naming the file and line; restore and it passes

## What Changes

- `src/lib/document.mjs`: one parser — BOM/CRLF, fences (G4), sections and
  duplicate siblings (G6–G8), tables (G10–G13), key lines (G14–G16), plus
  `tableRows`/`registerRows`/`keyLines` queries.
- `md.mjs` becomes a facade over it with the historical signatures; a grammar
  issue fails the read with `GrammarError` and `runGate` reports the rule id
  (not "gate crashed").
- Six duplicated register parsers are retired: `decisions.decisionRows`,
  `ledger.pendingBlockRequest`, `assessment.decisionRowsOf`, `final.didStatuses`,
  `sources.checkDecisionRefs`, `basis`'s B-* scan; `panel` reads headings with
  `sectionBody` and keys with `keyLines`.
- `checks/gates/document-only.mjs`: a gate that fails a gate source which
  re-derives a heading, a table row, or a key line from raw text.
- Test fixtures that wrote lone `| DEC-… |` rows (not valid tables) now write a
  header, a delimiter, and the row.
- 明确不做：no product behavior change beyond grammar violations now failing;
  no full Markdown parser; no change to the 14 requirements.

## Capabilities

### New Capabilities

- none: the parser serves `run-gates`, whose requirement landed in 1/3.

### Modified Capabilities

- none: `skip_specs: true` — this change implements the requirement written in
  `artifact-grammar-spec`; it adds no new contract.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.mjs` (new), `md.mjs`,
  `check.mjs`, `decisions.mjs`, `ledger.mjs`, `gates/{assessment,final,sources,
  basis,panel}.mjs`, `checks/gates/document-only.mjs`, `checks/gates/index.mjs`.
- Compatibility: valid documents read the same; a malformed one fails with a rule
  id instead of a best-effort answer. Six fixtures that encoded the old
  tolerance were repaired.
- Acceptance: the `document.spec` matrix names each rule; `document-only` is
  green with an empty allowlist; the two audit survivors are now killed.

## Decomposition

- source_issue: `2026-11-14-artifact-grammar`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: the norm, the executor, and the sampler are three owners.
- not_split_because: the parser's API is what the corpus keys off; splitting
  them would fork the rule ids.
- landing_order: `artifact-grammar-spec` → `document-ast` → `grammar-corpus`

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: does every structural read in every gate go through one
  parser that enforces the norm?
- adjacent contracts: the `document-only` gate; the six register readers.
- evidence seam: `tests/lib/core/document.spec.mjs`, `tests/checks/document-only.test.mjs`
- not in scope: the corpus and the kill-rate baseline (3/3).
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.mjs`
- discovery entry: `pnpm test:spec` (`document.spec`) and the `document-only` gate
- earliest capture layer: `document.mjs` parse + the gate lint
