# Tasks

## 1. Bidirectional workspace & import containment

- [x] 1.1 Add red regression tests in `tests/cli/init-workspace.e2e.ts` and `tests/cli/archive.e2e.ts`.
- [x] 1.2 Add ancestor run-bundle and run-set guards in `packages/bizsim-pack/src/lib/workspace.ts`, `src/lib/paths.ts`, and `scripts/bsim/commands/export.ts`.

## 2. Sighting

- [x] 2.1 Real entry: `bsim init --workspace <case>/work`, `createCase`, and `bsim import` all fail closed before writing.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-805-workspace-inside-case-accepted` fails red on reverse patch and passes green on HEAD.

## Delivery Record

- 外部行为: Workspaces inside existing run bundles are refused by `bsim init`, `/bizsim/cases/new`, `bsim setup`, and `bsim import`, and CLI `bsim import` refuses targets outside `<workspace>/runs/`.
- 影响面: `packages/bizsim-pack/src/lib/workspace.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/scripts/bsim/commands/export.ts`, `tests/cli/init-workspace.e2e.ts`, `tests/cli/archive.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI exit / workspace-run containment boundary bypass
- 选层理由: `tests/cli/init-workspace.e2e.ts` and `tests/cli/archive.e2e.ts` invoke the real CLI (`bsim init`, `bsim import`) and `createCase` route owner.
- 台阶: 2
- 实际跑了什么: `npx vitest run tests/cli/init-workspace.e2e.ts tests/cli/archive.e2e.ts tests/lib/case/case-export.spec.ts tests/cli/setup-boundaries.e2e.ts` (41/41 passed), `pnpm backlog:prove-red BUG-805-workspace-inside-case-accepted`.
- 证据坐标: `tests/cli/init-workspace.e2e.ts`, `tests/cli/archive.e2e.ts`
- 先红检查: Observed RED on both `init-workspace.e2e.ts` and `archive.e2e.ts` before fix; RED→GREEN via `pnpm backlog:prove-red BUG-805-workspace-inside-case-accepted`.
- 未执行的检查: `pnpm test:mutants`, `pack-artifact`, `pack-install` (scheduled at final full verification)

## Deviation Register

- none: single containment fix across workspace and import paths.
