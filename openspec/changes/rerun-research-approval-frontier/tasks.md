# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression (`tests/cli/commands.spec.ts`), observed red as `plan and ledger must agree after rerun (ledger=false, plan=true)`.
- [x] 1.2 Carry the confirmed `research_approve` rows alongside `frame_run` (`commands/rerun.ts`).
- [x] 1.3 Record the decision in `design.md`; no spec delta (`x-conforms-to` covers the rerun requirement).

## 2. Sighting

- [x] 2.1 Real entry: the real `rerun` handler over a real approved plan; the ledger and the plan agree afterwards, and a case without an approval is unchanged.
- [x] 2.2 Falsifier: the reverse patch carries only `frame_run`; the named regression must go red.

## Delivery Record

- 外部行为: a confirmed research approval survives an iteration rotation, so web access and the plan file stay consistent.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `tests/cli/commands.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rotation dropping a whole-case fact
- 选层理由: the defect is the rotation's own carry list, so the regression drives the real handler and then reads both the ledger and the plan.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts`; `pnpm verify:fast`.
- 证据坐标: `tests/cli/commands.spec.ts` (`bsim rerun keeps a confirmed research_approve row ...`)
- 先红检查: `plan and ledger must agree after rerun (ledger=false, plan=true)` failed before the fix; the same command passes after; `pnpm backlog:prove-red BUG-749` RED → GREEN.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- source: the defect was found by reviewer5's BUG-737 review (F11) and filed as BUG-749 rather than reopening the archived change.
