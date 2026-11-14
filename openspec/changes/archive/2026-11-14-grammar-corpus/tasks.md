# Tasks

## 1. Corpus

- [x] 1.1 One valid document per artifact (`frame`, `basis`, `assessment`).
- [x] 1.2 One invalid document per rejection rule (`G4`, `G8`, `G11`, `G12`,
      `G13`, `G15`), each with its `<!-- expect: ... -->` directive.
- [x] 1.3 `tests/lib/core/grammar-corpus.spec.mjs`: valid clean, invalid names
      its rule, the six rules are covered.

## 2. Baseline

- [x] 2.1 `tests/lib/core/paths.spec.mjs`: sibling prefix, parent walk, symlink
      escape, run-set root.
- [x] 2.2 `checks/mutants/run.mjs` with ten defects and the narrowest suite each.
- [x] 2.3 `pnpm test:mutants` reaches 10/10; a dirty tree is refused.

## 3. Sighting

- [x] 3.1 Real entry: `pnpm test:mutants` prints `10/10 killed`; `pnpm test:spec`
      runs the corpus.
- [x] 3.2 Falsifier: remove the `G12` document — the corpus test fails naming the
      missing rule. Point M9 back at the export suite — the baseline reports
      9/10.

## 4. Verification

- [x] 4.1 `pnpm test` / `pnpm test:spec`
- [x] 4.2 `pnpm verify:fast`
- [x] 4.3 `pnpm openspec:check`

## Delivery Record

- 外部行为: `pnpm test:mutants` injects ten canonical defects, runs the narrowest
  suite each, restores every file, and reports `10/10 killed` (exit 1 on a
  survivor); `pnpm test:spec` validates the grammar corpus — three artifacts,
  one valid document each, one invalid document per rejection rule (`G4`, `G8`,
  `G11`, `G12`, `G13`, `G15`), each failing with the rule id it declares.
- 影响面: `tests/fixtures/grammar/`, `tests/lib/core/grammar-corpus.spec.mjs`,
  `tests/lib/core/paths.spec.mjs`, `checks/mutants/run.mjs`, `package.json`,
  `docs/testing.md`, `tests/README.md`, `docs/design/85-artifact-grammar.md`,
  `tests/lib/README.md`.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:mutants` (10/10 killed, clean tree; the first run was
  9/10 with M9 surviving); `pnpm test:spec` (65 files, 3.6s); `pnpm test` (164
  files, 38.5s, 0 fail; the empty entry lane still names its owner);
  `pnpm verify:fast` (16 gates PASS); `pnpm openspec:check` PASS.
- 证据坐标: `runtime/reports/mutants.json` (local, written by the baseline) and
  the printed table; `tests/lib/core/grammar-corpus.spec.mjs`; the corpus
  documents under `tests/fixtures/grammar/`.
- 先红检查: (a) remove `tests/fixtures/grammar/basis/invalid/g12-missing-delimiter.md`
  — the corpus test fails naming the missing `G12` rule; restore and it passes;
  (b) point M9 (sibling prefix) back at `tests/cli/export.e2e.mjs` — the baseline
  reports 9/10; the fix was to add `tests/lib/core/paths.spec.mjs`, not to delete
  the mutant; with it the baseline is 10/10.
- 未执行的检查: the baseline is deliberately not in the commit path (ten
  processes once is a baseline, ten per commit is a tax); the pack gates were not
  run — `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- none: the corpus and the baseline are new files; no product behavior changed.
