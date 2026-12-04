# Tasks

## 1. Run protocol & gate enforcement cluster

- [x] 1.1 Write RED regression tests across `compat.e2e.mjs`, `pev-contract.e2e.mjs`, `artifact-gates.spec.mjs`, and `comparison-round.e2e.mjs`.
- [x] 1.2 Implement fixes in `check.mjs`, `lifecycle.mjs`, `gates/agent-pack.mjs`, `gates/pev.mjs`, `ledger.mjs`, `gates/final.mjs`, `decisions.mjs`, and `candidate/SKILL.md`.
- [x] 1.3 Verify GREEN across compat, gate, comparison-round, brief, preset, doc-contract, and defensive-coverage suites plus `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim advance`, `bsim check --gate pev|final|frame`, `bsim decide`, and `candidate/SKILL.md`.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` across `BUG-528`, `BUG-522`, `BUG-530`, `BUG-532`, and `BUG-542`.

## Delivery Record

- 外部行为: Prevents schema downgrade bypasses on `advance`, closes `ln`/`install`/`dd`/node-flag/case PEV tamper vectors, preserves `\|` in ledgers, enforces `brief_digest` presence/format in `checkFinal`, and unblocks PEV-C retry reconfirmation.
- 影响面: `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/src/lib/gates/agent-pack.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`, `checks/test/suite-census.json`.
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema downgrade bypass, validator tamper evasion, G11 ledger corruption, brief digest skip, candidate retry deadlock.
- 选层理由: Gate, CLI lifecycle, and comparison-round E2E/spec suites test every CLI transition and gate boundary directly.
- 台阶: 2
- 实际跑了什么: `compat.e2e.mjs`, `pev-contract.e2e.mjs`, `artifact-gates.spec.mjs`, `comparison-round.e2e.mjs`, `comparison-set.e2e.mjs`, `brief.e2e.mjs`, `presets.spec.mjs`, `doc-contract.spec.mjs`, `defensive-coverage.spec.mjs`, `pnpm verify:fast`.
- 证据坐标: `tests/lib/case/compat.e2e.mjs`, `tests/lib/gates/{pev-contract.e2e,artifact-gates.spec,comparison-round.e2e}.mjs`.
- 先红检查: All five tests failed RED before applying the fixes.
- 未执行的检查: full suite deferred to final batch settlement.

## Deviation Register

- none: conforms to existing `run/gates` and `run/protocol` specs without schema delta.
