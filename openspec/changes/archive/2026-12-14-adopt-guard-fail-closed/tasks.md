# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/cli/commands.spec.ts`: a reviewed `decision_review` case with a recorded `review_route finalize`, then (a) control unsatisfied guard, (b) `conditions: [null]`, (c) deleted `DECISION.json`.
- [x] 1.2 Fail closed on an absent brief for current-schema cases at `simulated`+ in `src/lib/ledger.ts`, and name a non-object conditions element in `src/lib/brief-core.ts`.
- [x] 1.3 Update the fixtures that adopted without a brief (`tests/lib/gates/artifact-gates.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`) so they exercise the guard with a real brief; record the decisions in `design.md`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim decide adopt` through the in-process CLI handler; the three states produce the control refusal and two named errors, and no row is recorded on refusal.
- [x] 2.2 Falsifier: the reverse patch removes the absent-brief rule and the conditions guard; the named regression must go red.

## Delivery Record

- 外部行为: H2 `adopt` refuses with a named error when a current-schema case has no brief or a malformed condition list, and never throws a raw `TypeError`; a well-formed brief with satisfied guards still adopts.
- 影响面: `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `tests/cli/commands.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/run/adoption-guard.e2e.ts`, `tests/lib/run/comparison-set.e2e.ts`, `tests/lib/run/h2-no-candidate.e2e.ts`, `tests/lib/run/navigation.e2e.ts`; window also names the neighbouring changes' files: `docs/architecture/data-and-storage.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/index.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-typed-tools.spec.ts`, `tests/lib/host/session-trace-contract.spec.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/helpers/bundle/final.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/gates.spec.ts`, `tests/lib/method/research.e2e.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (a gate that treats missing evidence as permission) / error-surface (a raw TypeError instead of a named refusal)
- 选层理由: the defect is in the decision writer's guard, so the regression drives the real CLI handler; a unit test on `adoptionGuardsOpen` would miss the absent-brief branch.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/run tests/cli tests/lib/gates tests/contracts` (110 files, 1005 tests, after the two fixture updates); `pnpm verify:fast`.
- 证据坐标: `tests/cli/commands.spec.ts` (`bsim decide adopt fails closed on missing DECISION.json at v12 ...`)
- 先红检查: `a null condition must be named, never a raw TypeError` failed (`AssertionError` on the escaped `TypeError`); after the fix the same command passes and the absent-brief case names the file; `pnpm backlog:prove-red BUG-740-adopt-fails-open-on-missing-decision-json-and-crashes-on-null-condition` RED → GREEN recorded in the card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- 影响面 attribution: the change was open while neighbouring changes landed, and the delivery-window resolver spans them; this list names the files this change touched first and labels the rest as the window. Only the first group is owned here.
- card file: the card's 修好判据 named `tests/lib/case/adopt.spec.ts`, which covers case-copy adoption, not H2 disposition. The regression landed in `tests/cli/commands.spec.ts` (the real `decide` handler) and the card's `永久回归` line was corrected.
