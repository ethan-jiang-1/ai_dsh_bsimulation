# Tasks: upgrade-migration-and-smoke-integrity

## 1. RED Regressions & Implementation

- [x] 1.1 Add 7 RED regression tests across `tests/checks/release/install-literals.test.mjs` (`BUG-361`), `tests/cli/resolver.e2e.mjs` (`BUG-362`), `tests/lib/case/compat.e2e.mjs` (`BUG-363`, `BUG-366`), `tests/lib/gates/gates.spec.mjs` (`BUG-364`), `tests/cli/setup-data.e2e.mjs` (`BUG-365`), and `tests/lib/case/portability.e2e.mjs` (`BUG-367`), observing 7/7 genuine RED failures before production edits.
- [x] 1.2 Fix `checks/release/upgrade-smoke.mjs` to wrap `vendor/dsh/apps/cli/src/bin.ts` in a temporary `.mjs` launcher when `DSH_BIN` is unset, migrate into `workspace/runs/case-migrated`, and assert zero manual drift on the migrated case (`BUG-361`).
- [x] 1.3 Update `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` to resolve `state.pack_accept.version` before `state.created_with` (`BUG-362`).
- [x] 1.4 Fix unversioned legacy migration in `packages/bizsim-pack/src/lib/case-ops.mjs` (`transferCaseIdentity`) and `packages/bizsim-pack/src/lib/init.mjs` (`writeRunRecord` -> `'legacy'`) (`BUG-363`), and allow omitted pre-v11 `- language:` compass lines in `packages/bizsim-pack/src/lib/gates/structure.mjs` (`BUG-364`).
- [x] 1.5 Add `--profile ${profile}` to `doctor --data` plugin-remove hints in `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` (`BUG-365`).
- [x] 1.6 Filter transient lock reclaim files via `skipNamesMatch: isTransientLockName` and refresh `MANUAL_FILES`, `reference/*`, and `bin/bsim{,.mjs,.cmd}` in `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs` (`BUG-366`), and remove checkout-relative repo paths from `packages/bizsim-pack/src/lib/manual.mjs::describeManualDrift` (`BUG-367`).

## 2. Sighting, Proof & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json`, run all 7 new regression tests + real `node checks/release/upgrade-smoke.mjs` + `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 7 cards (`BUG-361..367`), verify 7/7 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `checks/release/upgrade-smoke.mjs` 在 HEAD 端到端通过（`0.0.9 -> 0.5.6`）；案件内置 `bin/bsim.mjs` 在 `accept-pack` 后优先解析 `pack_accept.version`；`migrate-case` 支持无 `run_schema_version` 的旧案件并在 `RUN_RECORD.md` 记为 `legacy`，同时过滤 `.bsim.lock*` 瞬态锁残留并刷新手册与 `bin/bsim*`；`structure` 门禁放行 schema < 11 且无 `state.language` 时缺省 `- language:` 行；`doctor --data` 删除提示补齐 `--profile <name>`；`describeManualDrift` 不再泄露仓内相对路径 `packages/bizsim-pack/scaffold`。
- 影响面: `checks/release/upgrade-smoke.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `packages/bizsim-pack/src/lib/case-ops.mjs`, `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`, `packages/bizsim-pack/src/lib/manual.mjs`, `tests/checks/release/install-literals.test.mjs`, `tests/cli/resolver.e2e.mjs`, `tests/cli/setup-data.e2e.mjs`, `tests/lib/case/compat.e2e.mjs`, `tests/lib/case/portability.e2e.mjs`, `tests/lib/gates/gates.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: upgrade-smoke-rot / pack-accept-resolver-drift / legacy-migration-crash / pre-v11-compass-compat / doctor-hint-drift / migrate-stale-manual-and-lock-leak / checkout-path-leak (F7)
- 选层理由: 6 个确定性单测/端到端测试覆盖每条单点契约并支持反向补丁 `prove-red`，同时在隔离环境中实跑 `node checks/release/upgrade-smoke.mjs` 验证 `0.0.9 -> current` 真实升级全链路。
- 台阶: 2
- 实际跑了什么: 7/7 targeted C8 regressions PASS; `node checks/release/upgrade-smoke.mjs` (`upgrade smoke: PASS (0.0.9 -> 0.5.6, accept-pack continued, migrate-case forked, new case ok)`); `pnpm test:census`; `pnpm verify:fast` (21/21 pass); `pnpm backlog:prove-red` on BUG-361..367 (7/7 RED -> GREEN)
- 证据坐标: `tests/checks/release/install-literals.test.mjs` (`BUG-361`); `tests/cli/resolver.e2e.mjs` (`BUG-362`); `tests/lib/case/compat.e2e.mjs` (`BUG-363`, `BUG-366`); `tests/lib/gates/gates.spec.mjs` (`BUG-364`); `tests/cli/setup-data.e2e.mjs` (`BUG-365`); `tests/lib/case/portability.e2e.mjs` (`BUG-367`)
- 先红检查: 7/7 FAIL before implementation (BUG-361 upgrade-smoke `.ts` & non-`runs/`; BUG-362 `bin/bsim` exit 127; BUG-363 `migrate-case` status 2 `run_schema_version must be an integer`; BUG-364 `checkStructure` `language mismatch`; BUG-365 `doctor --data` missing `--profile`; BUG-366 `.bsim.lock.reclaim` copied + stale manuals; BUG-367 `packages/bizsim-pack/scaffold` leaked)
- 未执行的检查: Full `pnpm verify` & `pnpm test` (run immediately after C8 archives)

## Deviation Register

- none: landed as scoped with `vendor/dsh` untouched; `checks/release/artifact-manifest.json` intentionally left for explicit `pnpm export-dist` release cut.
