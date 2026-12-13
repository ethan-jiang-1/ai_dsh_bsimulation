# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression in `tests/cli/commands.spec.ts` using the real `advance`/`decide` handlers in-process: build a reviewed `decision_review` case, select a sketch candidate, pass PEV-C, `advance --to candidates`, then require `advance --to validated` to refuse and leave `candidates`.
- [x] 1.2 Thread `GateEvalOptions.targetPhase` through `runGates`/`evaluateGate` (`src/lib/check.ts`), judge the sketch boundary against it (`src/lib/gates/plan.ts`), and pass it from `bsim advance` (`scripts/bsim/commands/lifecycle.ts`).
- [x] 1.3 Record the decisions and the deliberate non-member (`closed` row) in `design.md`; no spec delta (`x-conforms-to` covers the existing boundary).

## 2. Sighting

- [x] 2.1 Real entry: `bsim advance --to validated` over a reviewed `decision_review` case with a sketch candidate; the refusal names the sketch boundary and the phase stays `candidates`.
- [x] 2.2 Falsifier: the reverse patch drops the target phase so the gate reads the committed phase again; the named regression must go red.

## Delivery Record

- 外部行为: a sketch plan can no longer enter `validated` through `bsim advance`; the same candidate declared `draft` still advances, and `bsim check --gate plan` keeps its standalone verdict.
- 影响面: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `tests/cli/commands.spec.ts`
- 验收面: none: L0 requires the full `pnpm test` lanes and coverage; this change ran `verify:fast` plus the gate/run/cli suites, named under 未执行的检查
- 证据等级: deterministic test
- 失败类: rule drift (a gate that reads committed state diverges between check and advance) / state-immutability (a refused transition must not commit)
- 选层理由: the defect only exists inside the transition, so the regression runs the real `advance` handler over a real artifact tree; a `runGate` unit test is blind to the transaction.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts tests/lib/gates tests/lib/run` (38 files, 479 tests); `pnpm verify:fast`.
- 证据坐标: `tests/cli/commands.spec.ts` (`bsim advance --to validated refuses candidate PLAN.md with plan_level sketch and leaves state at candidates`)
- 先红检查: `Missing expected exception: a thin sketch plan must not reach validated` before the fix; the same command passes after; `pnpm backlog:prove-red BUG-736-sketch-plan-bypasses-advance-to-validated-and-closed` RED → GREEN recorded in the card.
- 未执行的检查: `pnpm test` full lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- none: aligns with the planned Wave 2 change 3 (`BUG-736`).
