# Design

## Context

The parser executes `G1`–`G16`; `paths.mjs` executes `G17`–`G18`. What no asset
owns is the **sample**: the rules a gate relies on are only exercised by the
incidents that produced them. The audit's M9 survived every suite because
containment had no direct test; that is an asset hole, not a product bug, and it
is invisible to coverage.

## Goals / Non-Goals

**Goals.** One document per rejection rule with a declarative expectation; a
tracked, re-runnable kill-rate baseline; a rule for adding a rule.

**Non-Goals.** A property-test dependency; running mutants on every commit;
grading the product.

## Decisions

**D1. The document declares its expectation.** Each invalid file starts with
`<!-- expect: G11 "Basis Items" -->`. The corpus test reads the directive, picks
the read (a section read when a section is named, the parse otherwise), and
asserts the rule id. The alternative — encode the rule in the filename only —
cannot express which section to read.

**D2. Valid documents are part of the corpus.** A rule that rejects everything
would pass an invalid-only corpus. Each artifact has a valid document that must
parse and read clean.

**D3. The baseline is code, not a note.** `checks/mutants/run.mjs` holds the ten
defects, the narrowest suite for each, and the restore. It refuses a dirty tree
because a mutant is restored with `git checkout --`; it exits 1 on a survivor and
writes `runtime/reports/mutants.json`. It is not in the commit path: ten
processes once is a baseline, ten on every commit is a tax.

**D4. A survivor adds an asset, never lowers the rule.** M9 proved it: the first
run was 9/10, the answer was `tests/lib/core/paths.spec.mjs`, not deleting the
mutant or relaxing `insidePath`.

**D5. Adding a rule has a two-part cost.** A new grammar rule ships with a
document under `tests/fixtures/grammar/` and, when it is a rejection, an entry in
the baseline. The review asks for both; without the document the rule is prose.

## Alternatives

- **Generate cases from the grammar (property testing).** Deferred: it needs a
  new dependency and a generator model; the corpus proves the shape first.
- **One test file per rule.** Rejected: it repeats the runner's work and makes
  the corpus unreadable as a set.
- **Run the baseline in CI on every PR.** Deferred: ten processes are affordable
  but the baseline changes only when a rule or a suite changes; run it on a
  schedule or before a release, and always after touching the parser.

## Risks / Trade-offs

- **The baseline can rot** if a suite path changes. The harness prints the file
  it runs; a renamed suite is a loud failure, not a silent pass.
- **A corpus document can be wrong** (it might trigger the rule for the wrong
  reason). The directive asserts the rule id, so a wrong reason fails the test.
- **Ten mutants are a sample.** A survivor means "this suite did not
  distinguish", not "the product is broken"; the reading is in
  `docs/testing.md`.

## Migration Plan

No data migration. Land the corpus and the baseline, run `pnpm test:mutants`
(10/10), then the normal gates. New rules follow D5.
