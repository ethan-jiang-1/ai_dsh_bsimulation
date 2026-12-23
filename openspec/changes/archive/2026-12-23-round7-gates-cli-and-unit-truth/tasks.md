# Tasks

## 1. Round 7 CLI, gates, and unit truth fixes

- [x] 1.1 Red/regression tests landed in `tests/cli/round7-cli-truth.e2e.ts` and `tests/lib/gates/round7-gates-and-unit.spec.ts` (registered in `tests/lib/README.md`)
- [x] 1.2 Surgical production fixes landed across `packages/bizsim-pack/scripts/bsim/`, `src/lib/`, and `src/shared/what-if.ts`
- [x] 1.3 Stale/bug-asserting tests updated (`commands.spec.ts`, `sources.spec.ts`, `round1-cockpit-truth-boundaries.spec.ts`, `round1-numeric-truth.spec.ts`)

## 2. Sighting

- [x] 2.1 Real entry: run `pnpm build:pack`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast` and verify zero failures
- [x] 2.2 Falsifier: embed fix-only reverse patches and run `pnpm backlog:prove-red --batch` across all 30 cards; complete independent subagent review

## Delivery Record

- 外部行为: Harden CLI, profile-patch, workspace boundary, versioned gates, `publish` containment, ledger/decision semantics, digest/brief validation, `importCase` mode, and unit/formula contracts (`BUG-1075..1102`, `BUG-1128..1129`).
- 影响面: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/scripts/bsim/commands/runs.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/frame.ts`, `packages/bizsim-pack/src/lib/gates/phase-gates.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/setup-record.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/cli/round7-cli-truth.e2e.ts`, `tests/lib/gates/round7-gates-and-unit.spec.ts`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / gate bypass / containment / CLI exit / unit drift
- 选层理由: In-process gate/unit specs catch deterministic validation defects directly; CLI e2e tests exercise subprocess exit codes, env fallback, and YAML patch rewriting.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `pnpm test:spec` (178/178 passed), `pnpm test:e2e` (660/664 then 65/65 on all 4 fixed suites + new suites), `pnpm verify:fast`
- 证据坐标: `tests/cli/round7-cli-truth.e2e.ts`, `tests/lib/gates/round7-gates-and-unit.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` executed after checkpoint commit (results recorded per card in `_backlog/bugs/BUG-1075..1102,1128..1129`)
- 未执行的检查: `pack-artifact`, `pack-install`, `test:entry`, `test:coverage`, `test:mutants` (fast local gate; CI/release owns full pack/coverage/mutants)
- 归属文件: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/research.ts`, `packages/bizsim-pack/scripts/bsim/commands/runs.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/case-export.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/frame.ts`, `packages/bizsim-pack/src/lib/gates/phase-gates.ts`, `packages/bizsim-pack/src/lib/gates/read-state.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/setup-record.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/workspace.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/cli/round7-cli-truth.e2e.ts`, `tests/lib/gates/round7-gates-and-unit.spec.ts`, `tests/lib/README.md`, `tests/cli/commands.spec.ts`, `tests/lib/gates/sources.spec.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/human-control.e2e.ts`

## Deviation Register

- none: all 30 cards land inside their planned owner files without expanding scope.
