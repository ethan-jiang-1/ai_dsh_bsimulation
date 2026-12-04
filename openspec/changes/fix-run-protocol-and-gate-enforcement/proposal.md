# Proposal: fix-run-protocol-and-gate-enforcement

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

Five protocol and gate enforcement gaps undermined deterministic closure: (1) `bsim advance` fell back to `state.run_schema_version ?? 0` and `agent-pack.mjs` treated non-integer missing schema versions as legacy even when `RUN_RECORD.md` declared `v11` (`BUG-528`), (2) `checkPev` missed `ln`, `install`, `dd`, flagged `node` commands (`--input-type=module -e`), and case-variant `validate.md` tampering (`BUG-522`), (3) `ledger.mjs::cell` failed to escape `\` before `|`, causing `G11` table corruption on `\|` inputs (`BUG-530`), (4) `checkFinal` short-circuited on `actual !== null` when `regionDigest` returned `null` for missing or non-hex `brief_digest` (`BUG-532`), and (5) `decisions.mjs` rejected retry `candidate_selection --option select` at `candidates` phase while `candidate/SKILL.md` placed `--gate plan` before `candidate_selection` (`BUG-542`).

## 可观察断言

- 入口: `bsim advance`, `bsim check --gate pev|final|frame`, `bsim decide`, and `candidate/SKILL.md`.
- 看到: `bsim advance` enforces `record` and declared schema version when `state.json` drops `run_schema_version`; `checkPev` rejects `ln`/`install`/`dd`/`node --input-type=module -e` and lowercase `validate.md` mutations; `ledger.mjs` round-trips `\|` without `G11`; `checkFinal` rejects missing/non-hex `brief_digest`; and `candidates`-phase retry reconfirmation advances `comparison_round`.
- 反例: Reverting any of the five fixes causes its corresponding regression test across `compat.e2e.mjs`, `pev-contract.e2e.mjs`, `artifact-gates.spec.mjs`, or `comparison-round.e2e.mjs` to fail red.

## What Changes

- Export `runSchemaVersion` (`check.mjs`), use it in `lifecycle.mjs::advance` with explicit `'record'` check when `state.run_schema_version` is missing under a declared record version, and fall back to `declaredRecordVersion` in `agent-pack.mjs`.
- Expand `SHELL_MUTATE` and use case-insensitive `validate.md` matching in `gates/pev.mjs`.
- Escape `\` before `|` in `ledger.mjs::cell`.
- Require `!threw && actual !== briefDigest(runDir, brief)` in `gates/final.mjs`.
- Allow retry-only `candidate_selection --option select` at `candidates` when `comparisonSet` already exists (`decisions.mjs`), and order `candidate_selection` before `--gate plan` in `candidate/SKILL.md`.
- 明确不做：Does not alter unversioned legacy cases where neither `state.json` nor `RUN_RECORD.md` declares a schema version.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/check.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/src/lib/gates/agent-pack.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `packages/bizsim-pack/src/lib/ledger.mjs`, `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md`, `checks/test/suite-census.json`
- Compatibility: backward-compatible across unversioned legacy and v7–v11 runs.
- Acceptance: `tests/lib/case/compat.e2e.mjs`, `tests/lib/gates/{pev-contract.e2e,artifact-gates.spec,comparison-round.e2e,brief.e2e}.mjs`, `tests/lib/run/comparison-set.e2e.mjs`, `tests/contracts/{presets,doc-contract,defensive-coverage}.spec.mjs`.

## Decomposition

- source_issue: `BUG-528-advance-schema-downgrade-bypass`
- change_count: 1
- this_change: `fix-run-protocol-and-gate-enforcement`
- carried_issues: `BUG-522-pev-tamper-shell-bypass-ln-and-node-flags`, `BUG-530-ledger-cell-backslash-pipe-corrupts-g11`, `BUG-532-final-gate-skips-missing-or-malformed-brief-digest`, `BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order`
- why_this_many: All five bugs belong to `bsim`'s deterministic run-protocol state transitions, ledger writing, and gate verification contracts.
- not_split_because: Grouping these five run-protocol and gate fixes avoids five redundant OpenSpec changes while sharing one verification matrix across gate and lifecycle suites.
- landing_order: Single cluster landing across `check.mjs`, `lifecycle.mjs`, `agent-pack.mjs`, `pev.mjs`, `ledger.mjs`, `final.mjs`, `decisions.mjs`, and `candidate/SKILL.md`.

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `packages/bizsim-pack/src/lib/{check,ledger,decisions}.mjs`, `packages/bizsim-pack/src/lib/gates/{agent-pack,pev,final}.mjs`
- seam: gate
- bounded question: Do phase advances, tamper checks, ledger escaping, final brief digests, and candidate retries enforce every gate and protocol invariant without bypass or deadlock?
- adjacent contracts: `run/gates`, `run/protocol`
- evidence seam: `compat.e2e.mjs`, `pev-contract.e2e.mjs`, `artifact-gates.spec.mjs`, `comparison-round.e2e.mjs`
- not in scope: `rerun.mjs` phase list
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/` & `packages/bizsim-pack/src/lib/`
- discovery entry: `bsim advance`, `bsim check`, `bsim decide`
- earliest capture layer: L0 (`tests/lib/gates/`, `tests/lib/case/`)
