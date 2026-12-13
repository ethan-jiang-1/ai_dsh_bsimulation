# Tasks

## 1. Red tests and single-owner implementation

- [x] 1.1 Add the failing panel regression (directory-swapped `RUBRIC.md`/`PANEL.md`, no host path in the diagnostic) and the failing brief-writer regression (directory-swapped `FINAL.md`/`ASSESSMENT.md`, documents unchanged on refusal) — each observed red before the fix.
- [x] 1.2 Add `caseFiles.requireFile` and the run-relative `read` diagnostic (`src/lib/read.ts`), then use them in `checkPanel` (guarded reads) and `brief-render` (`targetProblem` + the present-but-not-regular `FINAL.md` preflight).
- [x] 1.3 Record the decisions and non-goals in `design.md`; no spec delta (`x-conforms-to` covers the contained-read and atomic-commit requirements).

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate panel` and the real `brief` handler in-process over real artifacts; the swapped entries fail with the relative artifact name and the regular files still pass/commit.
- [x] 2.2 Falsifier: the reverse patch restores `exists` for the rubric and the `isFile` skip for FINAL; both named regressions must go red.

## Delivery Record

- 外部行为: a required artifact that is not a regular file fails its gate or the brief preflight naming the run-relative path; a swapped `FINAL.md` no longer disappears from the commit set, and a legitimate regular file behaves as before.
- 影响面: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `tests/lib/gates/artifact-gates.spec.ts`, `tests/cli/commands.spec.ts`; window also names the neighbouring changes' files: `docs/reference/spec-trace.md`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/studio-store.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/gates.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: rule drift (a requirement read as a suggestion) / error-surface (host path in a diagnostic) / atomicity (a partial document set)
- 选层理由: the defects are in the shared read preflight and the writer's preflight, so the regressions use the real gate and the real handler over real artifacts; a unit test on `requireFile` alone would miss the skip/commit behaviour.
- 台阶: 3
- 实际跑了什么: `pnpm typecheck` (PASS); `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates tests/cli/commands.spec.ts tests/contracts tests/lib/cockpit` (626 tests); `pnpm verify:fast`.
- 证据坐标: `tests/lib/gates/artifact-gates.spec.ts` and `tests/cli/commands.spec.ts` (the two named regressions)
- 先红检查: `a directory-swapped panel/RUBRIC.md must fail the panel gate` and `Missing expected exception: a directory-swapped FINAL.md must fail the preflight` both failed before the fix (observed by stashing the fix); both pass after; `pnpm backlog:prove-red` RED → GREEN per card.
- 未执行的检查: full `pnpm test` lanes and `test:coverage` / `test:mutants` (CI/release owns them); `pack-install` and `pack-artifact` (skipped by `verify:fast`)

## Deviation Register

- none: aligns with the planned Wave 3 change 8 (`BUG-744/745` cluster).
