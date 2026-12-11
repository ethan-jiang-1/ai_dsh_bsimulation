# Tasks

## 1. Dynamic experimental-package guards (`pack` & `host-boundary`)

- [x] 1.1 Write red-first tests in `tests/checks/gates/framework.test.ts` and `tests/checks/gates/repo-gates.test.ts` covering `collectVendorExperimentalPackages` (63 packages incl. non-prefix `dsh-cua`/`dsh-tool-ralph` + empty/missing/non-dir fail-closed), `checkPack` (all 4 dep sections incl. `optionalDependencies`, `cordis.patch.yml` + `presets/lead/preset.patch.yml` incl. flow mappings & quoted keys, `dsh.client.inject`/`external`, root `package.json` all 4 sections, plus comment/`|-`/`|2-` prose non-false-positive), and `checkHostBoundary` (static/re-export/`import = require()`/dynamic `import()`/`require()`/`require.resolve()`/`import.meta.resolve()`/subpath/type-import/`.mts`, plus `hostService(ctx, 'inspector')` and `AGENT_TEAM_PROFILE_BUNDLE` string constant non-false-positive)
- [x] 1.2 Implement `collectVendorExperimentalPackages` + `toRootPackageName` in `checks/gates/lib.ts` and harden `checks/gates/pack.ts` and `checks/gates/host-boundary.ts` (using `checks/gates/ts-ast.ts`)
- [x] 1.3 Verify red -> green on `tests/checks/gates/framework.test.ts` and `tests/checks/gates/repo-gates.test.ts` with zero regressions to existing fixtures

## 2. Dev GUI symmetric reuse isolation & doc alignment

- [x] 2.1 Write red-first complementary tests in `tests/checks/dev/gui-permission-mode.test.ts` and `tests/checks/dev/fresh-start.test.ts` proving `--inspector` reverse reuse refusal, `--overlays` bidirectional reuse refusal, explicit `--permission-mode` & `--dsh-bin` mismatch replacement, `status --json` non-leakage of CLI flags, plain-to-plain hot reuse preservation, and legacy `gui.state` backward compatibility
- [x] 2.2 Fix `tools/dev/gui.sh` (`read_state()` reset, `GUI_OVERLAYS`/`GUI_DSH_BIN` state & non-leaking `--json` output, symmetric reuse guards on `--inspector`, `--overlays`, explicit `--permission-mode`, and explicit `--dsh-bin`)
- [x] 2.3 Align `docs/engineering/dev-environment.md` (`/export` disabled default + `captureFetch: true` plaintext warning) and `tools/dev/README.md` (`P6` includes `--inspector`)

## 3. Sighting & zero-side-effect verification

- [x] 3.1 Real entry: run `pnpm verify --strict-warnings` (31/31 gates PASS incl. `pack`, `pack-artifact`, `pack-install`, `host-boundary`, `openspec`), `pnpm test` (285/285 files, 2683/2683 tests PASS, `suite-census.json` updated), `pnpm lint`, `pnpm typecheck`, `jscpd` (0 clones on `checks/gates/` + `tools/dev/`), and confirm `git -C vendor/dsh status --porcelain` is empty and `packages/bizsim-pack/**` diff is empty
- [x] 3.2 Falsifier: verified 5/5 new tests failed RED before implementation (`fresh-start.test.ts` reverse `--inspector` returned `reused`, `gui-permission-mode.test.ts` `overlays` undefined, `framework.test.ts` missing collector & prose false-positive, `repo-gates.test.ts` allowed experimental imports), then turned 104/104 GREEN after implementation
- [x] 3.3 Independent guarded-seam review (`reviewer: subagent:e9aedb71-5884-46b7-a4db-288fba71e40c`) re-verification PASS before `pnpm openspec:archive`

## Delivery Record

- 外部行为: 加固 `pack` / `host-boundary` 门禁动态封堵全量上游实验包，修复 `tools/dev/gui.sh` 开发实例双向串用并对齐排障文档
- 影响面: `checks/gates/lib.ts`, `checks/gates/pack.ts`, `checks/gates/host-boundary.ts`, `tools/dev/gui.sh`, `tests/checks/gates/framework.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/dev/gui-permission-mode.test.ts`, `tests/checks/dev/fresh-start.test.ts`, `checks/test/suite-census.json`, `docs/engineering/dev-environment.md`, `tools/dev/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate blindspot (experimental package leakage into pack manifest/patches/client/imports), dev launcher state-reuse contamination (`--inspector` / `--overlays` / explicit flags), doc drift
- 选层理由: `tests/checks/gates/` (in-process gate unit/negative tests) and `tests/checks/dev/` (real bash + fake-DSH HTTP process tests) directly exercise the public gate functions and real `tools/dev/gui.sh` entry with deterministic speed and zero LLM/Chrome flake; live full-stack E2E is unnecessary because shipped pack runtime code is untouched.
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings` (31/31 gates PASS including `pack`, `pack-artifact`, `pack-install`, `host-boundary`, `openspec`); `pnpm test` (285/285 files, 2683/2683 tests PASS); `pnpm lint` (0 errors); `pnpm typecheck` (PASS); `pnpm exec jscpd --config .jscpd.json checks/gates/ tools/dev/` (0 clones)
- 证据坐标: `tests/checks/gates/framework.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/dev/gui-permission-mode.test.ts`, `tests/checks/dev/fresh-start.test.ts`, `runtime/reports/test/junit.xml`
- 先红检查: 实现前 4 个目标测试文件实跑 5 failed / 99 passed（`fresh-start.test.ts` 反向 `--inspector` 返回 `reused`、`gui-permission-mode.test.ts` `overlays` 为 `undefined`、`framework.test.ts` 缺动态收集且旧正则误报提示词散文、`repo-gates.test.ts` 放行实验包导入）；实现后 104/104 全绿
- 未执行的检查: none

## Deviation Register

- none: all implementation tasks followed the planned single-change boundary without deviations.
