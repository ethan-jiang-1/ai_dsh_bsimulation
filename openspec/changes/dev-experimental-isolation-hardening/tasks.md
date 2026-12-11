# Tasks

## 1. Dynamic experimental-package guards (`pack` & `host-boundary`)

- [ ] 1.1 Write red-first tests in `tests/checks/gates/framework.test.ts` and `tests/checks/gates/repo-gates.test.ts` covering `collectVendorExperimentalPackages` (63 packages incl. non-prefix `dsh-cua`/`dsh-tool-ralph` + empty/missing fail-closed), `checkPack` (all 4 dep sections incl. `optionalDependencies`, `cordis.patch.yml` + `presets/lead/preset.patch.yml`, `dsh.client.inject`/`external`, root `package.json`, plus comment/prose non-false-positive), and `checkHostBoundary` (static/re-export/dynamic `import()`/`require()`/subpath/type-import, plus `hostService(ctx, 'inspector')` and `AGENT_TEAM_PROFILE_BUNDLE` string constant non-false-positive)
- [ ] 1.2 Implement `collectVendorExperimentalPackages` + `toRootPackageName` in `checks/gates/lib.ts` and harden `checks/gates/pack.ts` and `checks/gates/host-boundary.ts` (using `checks/gates/ts-ast.ts`)
- [ ] 1.3 Verify red -> green on `tests/checks/gates/framework.test.ts` and `tests/checks/gates/repo-gates.test.ts` with zero regressions to existing fixtures

## 2. Dev GUI symmetric reuse isolation & doc alignment

- [ ] 2.1 Write red-first complementary tests in `tests/checks/dev/gui-permission-mode.test.ts` and `tests/checks/dev/fresh-start.test.ts` proving `--inspector` reverse reuse refusal, `--overlays` bidirectional reuse refusal, explicit `--permission-mode` mismatch replacement, plain-to-plain hot reuse preservation, and legacy `gui.state` backward compatibility
- [ ] 2.2 Fix `tools/dev/gui.sh` (`read_state()` reset, `GUI_OVERLAYS` state & `--json` output, symmetric reuse guards on `--inspector`, `--overlays`, explicit `--permission-mode`, and explicit `--dsh-bin`)
- [ ] 2.3 Align `docs/engineering/dev-environment.md` (`/export` disabled default + `captureFetch: true` plaintext warning) and `tools/dev/README.md` (`P6` includes `--inspector`)

## 3. Sighting & zero-side-effect verification

- [ ] 3.1 Real entry: run `pnpm verify`, `pnpm test` (update `checks/test/suite-census.json` via `pnpm test:census` if counts change), `pnpm lint`, `pnpm dup`, `pnpm typecheck`, and confirm `git -C vendor/dsh status --porcelain` is empty and `packages/bizsim-pack/**` diff is empty
- [ ] 3.2 Falsifier: verify red proofs fire on injected experimental package and broken `gui.sh` reuse guard, then restore and re-verify green
- [ ] 3.3 Independent guarded-seam review (`reviewer: subagent:<id>`) before `pnpm openspec:archive`

## Delivery Record

- 外部行为: 加固 `pack` / `host-boundary` 门禁动态封堵全量上游实验包，修复 `tools/dev/gui.sh` 开发实例双向串用并对齐排障文档
- 影响面: `checks/gates/lib.ts`, `checks/gates/pack.ts`, `checks/gates/host-boundary.ts`, `tools/dev/gui.sh`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/dev/gui-permission-mode.test.ts`, `tests/checks/dev/fresh-start.test.ts`, `checks/test/suite-census.json`, `docs/engineering/dev-environment.md`, `tools/dev/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate blindspot (experimental package leakage into pack manifest/patches/client/imports), dev launcher state-reuse contamination (`--inspector` / `--overlays` / explicit flags), doc drift
- 选层理由: `tests/checks/gates/` (in-process gate unit/negative tests) and `tests/checks/dev/` (real bash + fake-DSH HTTP process tests) directly exercise the public gate functions and real `tools/dev/gui.sh` entry with deterministic speed and zero LLM/Chrome flake; live full-stack E2E is unnecessary because shipped pack runtime code is untouched.
- 台阶: n/a
- 实际跑了什么: 待落地后填写
- 证据坐标: 待落地后填写
- 先红检查: 待落地后填写
- 未执行的检查: 待落地后填写

## Deviation Register

- none: all tasks follow the planned single-change boundary without deviations.
