# Tasks

## 1. Set-aware validated path

- [x] 1.1 Red test first: `tests/lib/gates/comparison-round.e2e.mjs` :: `a confirmed multi-member set advances to validated and records H2`
- [x] 1.2 `checkPlan` validates every confirmed set member's PLAN.md (active-slot fallback)
- [x] 1.3 `appendDecision` accepts a confirmed set member for H2 at validated

## 2. Docs and trace

- [x] 2.1 Update the `run-gates` requirement proof in `docs/spec-trace.md`
- [x] 2.2 Record the decision in `docs/decisions.md` only if it changes a D-line (it does not; no entry)

## 3. Sighting

- [x] 3.1 Real entry: run `bsim advance --to validated` then `bsim decide --type candidate_disposition --candidate C2` on the fixture set; record the exit codes and row
- [x] 3.2 Falsifier: restore the `active_candidate` requirement in `checkPlan`; the new test must go red; restore it

## Delivery Record

- 外部行为: A confirmed C1/C2 set advances from `candidates` to `validated` after per-member PEV-C passes, and H2 records the adopted member.
- 影响面: `src/lib/gates/plan.mjs`, `src/lib/ledger.mjs`, `tests/lib/gates/comparison-round.e2e.mjs`, `docs/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/comparison-round.e2e.mjs`; comparison-set/h2-no-candidate/candidate-plan/pev-contract; `pnpm test:spec`; `pnpm test`; `pnpm test:coverage`; `pnpm verify:fast`
- 证据坐标: `tests/lib/gates/comparison-round.e2e.mjs` :: `a confirmed multi-member set advances to validated and records H2`; red before the fix at `advance --to validated` exit 2 (`plan gate needs an active candidate`)
- 先红检查: the new test failed at the validated advance before the plan-gate fix (exit 2, `plan gate needs an active candidate`), then at H2 (`requires an active candidate unless H1 finalize`), then passed
- 未执行的检查: `pnpm verify` (full, including pack-install) was not run; `pnpm verify:fast`, `pnpm test`, and `pnpm test:coverage` were

## Deviation Register

- none: no deviation yet
