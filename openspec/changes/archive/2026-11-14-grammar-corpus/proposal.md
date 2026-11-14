# Proposal: grammar-corpus

## Why

The grammar is executed by one parser and one requirement, but the samples are
still ad hoc. The 2026-11-14 kill-rate audit shows why that matters: the two
survivors were the same rule at an adjacent construction, and even after the
parser landed, the containment rule had **no direct test** — M9 survived the
suite until a matrix was written for it. A rule without a document is prose; an
asset without a kill-rate is a belief.

## 可观察断言

- 入口: `pnpm test:spec` (the grammar corpus) and `pnpm test:mutants`
- 看到: every invalid document under `tests/fixtures/grammar/` fails with the
  rule id it declares, every valid one parses clean, and the ten-defect baseline
  reports `10/10 killed`
- 反例: delete the `G12` document — the corpus test fails naming the missing
  rule; point M9 back at the export suite — the baseline drops to 9/10

## What Changes

- `tests/fixtures/grammar/<artifact>/{valid,invalid}`: three artifacts, one
  valid document each, and one invalid document per rejection rule (`G4`, `G8`,
  `G11`, `G12`, `G13`, `G15`), each carrying `<!-- expect: Gnn ["section"] -->`.
- `tests/lib/core/grammar-corpus.spec.mjs`: valid documents parse and read
  clean; each invalid document fails with its declared rule; the six rules are
  covered.
- `tests/lib/core/paths.spec.mjs`: the containment matrix (`G17` sibling prefix,
  parent walk, run-set root; `G18` symlink escape).
- `checks/mutants/run.mjs` + `pnpm test:mutants`: ten canonical defects, the
  narrowest suite each, restored with `git checkout`, refusing a dirty tree.
- 明确不做：no new dependency (no fast-check), not in the commit path, no
  product change.

## Capabilities

### New Capabilities

- none: the corpus and the baseline prove `run-gates`; they add no contract.

### Modified Capabilities

- none: `skip_specs: true` — the contract is already in the spec; this change
  adds the samples and the measurement.

## Impact

- Owner files: `tests/fixtures/grammar/`, `tests/lib/core/grammar-corpus.spec.mjs`,
  `tests/lib/core/paths.spec.mjs`, `checks/mutants/run.mjs`, `package.json`,
  `docs/testing.md`, `tests/README.md`, `docs/design/` grammar page.
- Compatibility: none for the product; the baseline needs a clean tree and is
  not part of `pnpm test` or the commit path.
- Acceptance: `pnpm test:mutants` is 10/10; the corpus test names every rule; the
  two audit survivors are in the corpus or the matrix.

## Decomposition

- source_issue: `2026-11-14-artifact-grammar`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the norm, the executor, and the sampler are three owners.
- not_split_because: the corpus keys off the parser's rule ids and the baseline
  keys off the suites the corpus and the parser own; one change keeps them in
  step.
- landing_order: `artifact-grammar-spec` → `document-ast` → `grammar-corpus`

## Change Focus

- primary owner: `tests/fixtures/grammar/` + `checks/mutants/run.mjs`
- seam: gate
- bounded question: is every rule sampled by a document, and can the assets tell
  a defect from a passing run?
- adjacent contracts: `docs/testing.md` evidence table; the `document-only` gate.
- evidence seam: `tests/lib/core/grammar-corpus.spec.mjs` and `pnpm test:mutants`.
- not in scope: a property-test dependency; CI wiring for the baseline.
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tests/fixtures/grammar/` and `checks/mutants/run.mjs`
- discovery entry: `pnpm test:mutants` and the corpus suite
- earliest capture layer: the corpus document for a new rule
