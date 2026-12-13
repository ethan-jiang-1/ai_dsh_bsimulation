# Tasks

## 1. Red test and single-owner implementation

- [x] 1.1 Add the failing regression (`tests/cli/commands.spec.ts`), observed red before the fix.
- [x] 1.2 Rewrite the staged brief's label line case-insensitively, fence-aware, through the contained writer (`commands/migrate.ts`).
- [x] 1.3 Record the decisions in `design.md`; no spec delta (`x-conforms-to` covers the migrate requirement).

## 2. Sighting

- [x] 2.1 Real entry: the real `migrate-case` handler over a reviewed case; the copy passes `--gate panel`, the source is byte-identical, and a case without a brief is unchanged.
- [x] 2.2 Falsifier: the reverse patch stops the rewrite; the named regression must go red.

## Delivery Record

- 外部行为: a migrated copy's panel brief binds to the copy's own run id, so the copy passes its own panel gate; the source is untouched.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `tests/cli/commands.spec.ts`; window also names the neighbouring changes' files: `docs/reference/spec-trace.md`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/studio-store.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: stale identity (a copied artifact keeps the source's binding)
- 选层理由: the defect is the handler's own staging step, so the regression drives `migrate-case` and then the real gate on the copy.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts`; `pnpm verify:fast`.
- 证据坐标: `tests/cli/commands.spec.ts` (`bsim migrate-case updates panel/brief.md Run identity ...`)
- 先红检查: `the migrated brief names the new run id` failed before the fix; the same command passes after; `pnpm backlog:prove-red BUG-746` RED → GREEN.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- split: the card first landed inside `derived-surfaces-refresh`; review found a write (rebinding identity) is not the same contract family as a stale read, so it moved here with its own review and archive.
