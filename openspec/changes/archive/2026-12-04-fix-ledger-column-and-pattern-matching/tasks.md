# Tasks

## 1. Header-Indexed Tables & Strict Pattern Matching

- [x] 1.1 Add red regressions across `research.e2e.mjs`, `did-settlement.e2e.mjs`, `sources.spec.mjs`, and `gates.spec.mjs`, and observe RED on all 4 before edits.
- [x] 1.2 Implement header lookup in `research.mjs` and `gates/assessment.mjs`, `/^B-\d+$/` + cross-check in `gates/basis.mjs`, and bullet stripping in `gates/panel.mjs`.
- [x] 1.3 Run all 6 gate/method/defensive suites (110/110 pass), update `suite-census.json`, commit, run `verify:fast`, and run `prove-red` x4.

## 2. Sighting

- [x] 2.1 Real entry: `bsim research accept` / `updateSourceReadiness` and `bsim check --gate assessment|basis|panel` operate on real ledgers with reordered columns and Markdown bullets.
- [x] 2.2 Falsifier: Reverting any of BUG-499/501/491/492 hunks fails its regression test via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: Reordered `BASIS.md ## Sources` and `assessment/DECISIONS.md` columns resolve accurately by header name; bare `human:` reviewers, malformed `B-1a` IDs + missing `basis.json` parity, and bulleted `- none` / `- 无分歧` split panels are cleanly rejected.
- 影响面: `packages/bizsim-pack/src/lib/research.mjs`, `packages/bizsim-pack/src/lib/gates/assessment.mjs`, `packages/bizsim-pack/src/lib/gates/basis.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `tests/lib/method/research.e2e.mjs`, `tests/lib/gates/did-settlement.e2e.mjs`, `tests/lib/gates/sources.spec.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / positional table indexing & regex drift
- 选层理由: All four are deterministic ledger reader/writer and gate validators tested directly in-process via `runGate`, `updateSourceReadiness`, and `appendSourceRow`.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/method/research.e2e.mjs tests/lib/gates/did-settlement.e2e.mjs tests/lib/gates/sources.spec.mjs tests/lib/gates/gates.spec.mjs tests/lib/gates/artifact-gates.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (110/110 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x4.
- 证据坐标: `tests/lib/method/research.e2e.mjs`, `tests/lib/gates/did-settlement.e2e.mjs`, `tests/lib/gates/sources.spec.mjs`, `tests/lib/gates/gates.spec.mjs`
- 先红检查: Observed all 4 new regressions fail RED before source edits (`needs_check !== evidence_ready`, `unknown status "high"`, `must reject bullet no-dissent`, `true !== false`).
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to ledger header indexing and strict token matching across the 4 modules.
