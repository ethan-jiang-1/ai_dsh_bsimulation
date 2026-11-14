# Tasks

## 1. One parser

- [x] 1.1 Red test first: `tests/lib/core/document.spec.mjs` — one case per rule
      `G1`–`G16`, including the two audit survivors (fenced table, key case).
- [x] 1.2 `src/lib/document.mjs`: blocks, fences, scoped sections, tables, keys,
      `tableRows`/`registerRows`/`keyLines`, `GrammarError`.
- [x] 1.3 `md.mjs` facade over the parser; `runGate` reports the rule id.

## 2. One vocabulary

- [x] 2.1 Retire the six register scanners (`decisions`, `ledger`, `assessment`,
      `final`, `sources`, `basis`) onto `registerRows`.
- [x] 2.2 `panel` reads headings with `sectionBody` and fields with `keyLines`.
- [x] 2.3 Repair the six fixtures that wrote a lone `| DEC-… |` row as a table.

## 3. One rule for gates

- [x] 3.1 `checks/gates/document-only.mjs` plus its registration and README row.
- [x] 3.2 `tests/checks/document-only.test.mjs`: each pattern names a synthetic
      violation, a content scan passes, the real tree is clean.

## 4. Sighting

- [x] 4.1 Real entry: `bsim check` on a fixture with a fenced table, a duplicate
      heading, a short row, and a differently-cased key — each fails naming its
      rule id.
- [x] 4.2 Falsifier: add `startsWith('|')` to a gate; `document-only` fails
      naming the file; restore it. The two audit mutants (M2, M3) must now be
      killed by the spec lane.

## 5. Verification

- [x] 5.1 `pnpm test:spec` / `pnpm test`
- [x] 5.2 `pnpm verify:fast`
- [x] 5.3 `pnpm openspec:check`

## Delivery Record

- 外部行为: every gate reads one parsed document. A grammar violation fails the
  read with its rule id (`G4` unclosed fence, `G8` duplicate heading, `G11` row
  width, `G12` delimiter, `G13` second table, `G15` duplicate header key) instead
  of a best-effort answer or `gate crashed`; `bsim check --gate basis` on a valid
  bundle prints PASS and on a short row prints the `G11` message. The
  `document-only` gate fails a gate source that re-derives a heading, a table
  row, or a key line from raw text. Six duplicated row-register scanners are
  gone (`decisions`, `ledger`, `assessment`, `final`, `sources`, `basis`).
- 影响面: `packages/bizsim-pack/src/lib/document.mjs` (new), `md.mjs`,
  `check.mjs`, `decisions.mjs`, `ledger.mjs`,
  `gates/{assessment,final,sources,basis,panel}.mjs`,
  `checks/gates/document-only.mjs`, `checks/gates/index.mjs`, `checks/README.md`,
  `tests/lib/core/document.spec.mjs`, `tests/checks/document-only.test.mjs`, and
  six fixtures that wrote a lone register row as a table
  (`tests/lib/cockpit/{cockpit-cases.e2e,fixtures}.mjs`,
  `tests/lib/state/navigation.e2e.mjs`, `tests/lib/gates/sources.spec.mjs`,
  `tests/lib/gates/scenario.spec.mjs`, `tests/lib/gates/did-settlement.e2e.mjs`).
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test:spec` (63 files, 5.1s); `pnpm test` (162 files, 40.9s,
  0 fail; the empty entry lane still names its owner); `pnpm verify:fast` (16
  gates PASS); `pnpm openspec:check` PASS. Real entry: `bsim check <run> --gate
  basis` printed `PASS basis`, then after one short row printed `FAIL basis` and
  `G11: table under "Basis Items" row 1 has 2 cells, header has 13`.
- 证据坐标: `tests/lib/core/document.spec.mjs` (one case per rule, including the
  two audit survivors), `tests/checks/document-only.test.mjs`, and the CLI output
  above. The audit's M2 is killed by the `G9` case; M3 by the key-case case.
- 先红检查: three mutations, each restored and re-run green — (a) append
  `t.trim().startsWith("|")` to `gates/panel.mjs`, `document-only` reports
  `panel.mjs:126: table-row scan`; (b) remove fence awareness from the table scan
  in `document.mjs`, `document.spec` fails `G9: a fenced heading is not a section
  and a fenced table is not a table`; (c) keep the original case of a declared
  key, `document.spec` fails two key cases.
- 未执行的检查: none for this change's face. The pack gates were not run —
  `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- deviation: the change grew from "parse layer" to "six duplicated register
  readers and six malformed fixtures". Basis: they are the same defect pattern
  (a gate re-deriving structure); leaving them would keep the grammar partial and
  the lint would have to allowlist them. No product behavior changed beyond
  malformed documents failing with a rule id.
