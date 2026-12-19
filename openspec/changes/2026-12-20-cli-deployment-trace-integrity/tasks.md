# Tasks

## 1. CLI/deployment/trace red→green

- [x] 1.1 Add six named Round 1 regressions in `tests/lib/run/round1-cli-deployment-trace.e2e.ts` for flag values, profile patches, doctor/setup isolation, trace/summary/table, session tool latch and corrupt zstd, and v8/migrate/adopt/start.
- [x] 1.2 Fix `parseCommand`/help scanning, profile block/trivia/quote/nesting scanning and symlink-refusing writer, doctor roots/setup rollback, boundary-anchored portable paths, TRACE table header, latest tools, lead read catch and duplicate smell, schema-aware navigation, declared-version migration, hidden adopt names, and child error handling.
- [x] 1.3 Keep existing profile-patch, CLI/installation, trace/evidence/session suites green.

## 2. Sighting

- [x] 2.1 Real entry: the six Round 1 C9 paths (`bsim block --reason --help`, uninstall/profile patch, doctor/setup, trace summary/TRACE render, session summary/diagnose, v8 nextGate/migrate-case/adopt/start).
- [x] 2.2 Falsifier: restoring any one boundary check turns the matching named regression red.

## Delivery Record

- 外部行为: CLI refuses help-like flag values without writing; profile patch preserves rows/comments and refuses symlink ancestry; doctor errors on any DSH-home workspace and failed setup leaves no home/profile; trace summary is portable and TRACE tables parse; latest request header tools win and bad zstd yields one unreadable smell; v8 navigation matches its gates; v99 migration refuses and legacy question survives; hidden adopt source is rejected and missing `--dsh` exits cleanly.
- 影响面: `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/start.ts`, `packages/bizsim-pack/scripts/bsim/env.ts`, `packages/bizsim-pack/scripts/bsim/profile-patch.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/review.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/paths.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/lib/README.md`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/round1-cli-deployment-trace.e2e.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: CLI input / profile patch parsing and symlinks / deployment isolation and rollback / portable trace path and markdown tables / session log summary and corrupt archive / legacy navigation and migration boundaries
- 选层理由: e2e CLI tests exercise the real process exit/output for user-facing mutations, while direct module calls exercise profile/trace/session helpers; no model generation or live host is required because these are deterministic boundary readers.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/run/round1-cli-deployment-trace.e2e.ts tests/installation/profile-patch.spec.ts tests/installation/setup-doctor-boundaries.e2e.ts tests/cli/doctor.e2e.ts tests/cli/doctor-checks.e2e.ts tests/cli/setup.e2e.ts tests/cli/start.e2e.ts tests/cli/adopt.e2e.ts tests/cli/uninstall.e2e.ts tests/cli/commands.spec.ts tests/cli/env.spec.ts tests/cli/command-matrix.spec.ts tests/lib/evidence/trace.spec.ts tests/lib/evidence/session-log.spec.ts tests/lib/evidence/trajectory-diagnose.spec.ts tests/lib/evidence/trace-run.spec.ts` = 16 files 216 tests passed; `pnpm typecheck` and `pnpm lint` ran after the code changes.
- 证据坐标: `tests/lib/run/round1-cli-deployment-trace.e2e.ts`, `tests/installation/profile-patch.spec.ts`, `tests/cli/doctor.e2e.ts`, `tests/cli/doctor-checks.e2e.ts`, `tests/cli/setup.e2e.ts`, `tests/cli/start.e2e.ts`, `tests/cli/adopt.e2e.ts`, `tests/cli/uninstall.e2e.ts`, `tests/lib/evidence/trace.spec.ts`, `tests/lib/evidence/session-log.spec.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`
- 先红检查: Round 1 C9 track 6 R1-43..48 showed `--help` swallowed and feedback written, patch rows/comments lost and symlink escaped, doctor status 0 and setup leftover, cwd leak/mangled path/zero tables, stale tools/zstd crash/duplicate smells, and v8 nav mismatch/migrate laundered/adopt `.archive`/start crash.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- The C9 regression also uncovered one B-adjacent contained-write return: `writeTrace` now returns the lexical run path (matching its existing test) after a canonical-target write; it does not change trace content or gate semantics.
