# Tasks

## 1. Specimen schema parity gate and upgrade

- [x] 1.1 RED: Add `checkBundledSpecimens` in `checks/gates/pack.ts` reusing `RUN_SCHEMA_VERSION` and `resolveBundledSpecimen`; verify `pnpm verify:fast` fails on current `v12` `cafe-payback`
- [x] 1.2 GREEN: Upgrade `packages/bizsim-pack/specimens/cafe-payback/{state.json,RUN_RECORD.md,CURRENT.md}` to `v14` (`CURRENT.md` regenerated via `deriveCompass`)
- [x] 1.3 Update `tests/lib/cockpit/specimen.spec.ts` (assert `RUN_SCHEMA_VERSION` parity and remove synthetic `v13SimState` override), update `tests/contracts/cockpit-charts-whatif.spec.ts` sample schema to `14`, and add Pass → Fail → Pass fault-injection tests in `tests/checks/gates/round8-pack-gate-truth.test.ts`
- [x] 1.4 Update `docs/architecture/run-state.md` and `docs/architecture/data-and-storage.md` to `v7..v14` with 4-tier asset policy, 3-layer version evolution, and honest `bsim migrate-case` boundary (`R-028`), plus schema-doc guard in `tests/contracts/doc-contract.spec.ts`

## 2. Sighting and Closeout

- [x] 2.1 Real entry: `pnpm verify:fast` (`pack` gate) and `GET /bizsim/projection?specimen=cafe-payback` (via `specimen.spec.ts`)
- [x] 2.2 Falsifier: Downgrade `specimens/cafe-payback/state.json` to `v12`, set `session_id: 'session-leak'`, and remove/symlink `specimens/`; `checkPack` fails each case (covered by `round8-pack-gate-truth.test.ts`)
- [x] 2.3 Independent review (`subagent:a59181de-423e-4848-bea6-ffed21f02b74`, `VERDICT: APPROVED`), `pnpm verify:closeout`, archive change + issue + research thread, and add `docs/reference/spec-trace.md` proof row

## Delivery Record

- 外部行为: Bundled read-only specimen `cafe-payback` declares `run_schema_version: 14`, `checks/gates/pack.ts` enforces bundled specimen parity with `RUN_SCHEMA_VERSION` and `resolveBundledSpecimen` (zero new gate), and architecture docs state `v7..v14` plus the 4-tier asset policy and 3-layer version evolution (`R-028` preserved for legacy fixtures and `runtime/` runs).
- 影响面: `checks/gates/pack.ts`, `packages/bizsim-pack/specimens/cafe-payback/state.json`, `packages/bizsim-pack/specimens/cafe-payback/RUN_RECORD.md`, `packages/bizsim-pack/specimens/cafe-payback/CURRENT.md`, `tests/lib/cockpit/specimen.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `tests/checks/gates/round8-pack-gate-truth.test.ts`, `docs/architecture/run-state.md`, `docs/architecture/data-and-storage.md`, `tests/contracts/doc-contract.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema drift / pack gate bypass / stale architecture docs
- 选层理由: `tests/checks/gates/round8-pack-gate-truth.test.ts` exercises `checkPack` directly against isolated filesystem fixtures; `specimen.spec.ts` hits the real `SPECIMEN_GATES` and `crossCheckBrief` runtime; `doc-contract.spec.ts` compares docs straight against `SUPPORTED_SCHEMA_MIN` and `RUN_SCHEMA_VERSION`.
- 台阶: 2
- 实际跑了什么: `pnpm verify:closeout -- --base 4a3899fc` (`verify --strict-warnings` 32/32, `test:spec` 193/193 / 1959, `test:e2e` 77/77 / 712, `test:checks` 124/124 / 1064), `pnpm build:pack`, targeted vitest (146/146 after coherent-v12 test tweak: `round8-pack-gate-truth.test.ts` 10/10)
- 证据坐标: RED `runtime/reports/verify/2026-12-27T02-22-02-767Z.json` (`FAIL pack: specimen cafe-payback run_schema_version is 12, expected current RUN_SCHEMA_VERSION (14)`); GREEN `runtime/reports/verify/2026-12-27T02-24-34-310Z.json` (32/32 gates); reviewer `subagent:a59181de-423e-4848-bea6-ffed21f02b74` (`VERDICT: APPROVED`)
- 先红检查: TRUE RED verified before upgrading `cafe-payback` — `pnpm verify:fast` exited 1 with `FAIL pack: specimen cafe-payback run_schema_version is 12, expected current RUN_SCHEMA_VERSION (14)`
- 未执行的检查: `pnpm test:mutants` (release/CI baseline), live browser reload check (no client UI code changed)
- 删除项: Deleted the synthetic `v13SimState` override in `tests/lib/cockpit/specimen.spec.ts` and stale `v12` / `v7..v12` claims in `docs/architecture/run-state.md` and `docs/architecture/data-and-storage.md`.

## Deviation Register

- none: Exact `docs/reference/spec-trace.md` proof row to add at archive time (not updated pre-archive per `map-guard`):
  `| platform/distribution | Bundled specimens track current RUN_SCHEMA_VERSION and pass all specimen gates | \`tests/checks/gates/round8-pack-gate-truth.test.ts\` :: checkPack enforces bundled specimen RUN_SCHEMA_VERSION parity and gate validity (Pass -> Fail -> Pass) |`
