# Tasks

## 1. RED tests first & migration prep

- [x] 1.1 Create `tests/checks/gates/pack-gate.test.ts` carrying all 8 `checkPack` tests from the retiring `round8-pack-gate-truth` suite (preserving the exact `spec-trace.md` specimen title verbatim) plus 5 new YAML 1.2 structural tests (multi-line flow preserving keys, unicode-escaped `"conf\u0069g"` clobber, anchor `&cfg` + alias `*cfg`, `config.plugins` non-row boundary, invalid YAML / non-array root error).
- [x] 1.2 Migrate the `checkZeroApproval` quoted-key test into `tests/checks/gates/zero-approval.test.ts`.
- [x] 1.3 Run `tests/checks/gates/pack-gate.test.ts` against the unmodified `checks/gates/pack.ts` and record the RED failures.

## 2. Implementation: single-owner `yaml` parser

- [x] 2.1 Add `"yaml": "^2.9.0"` to root `package.json` `devDependencies`, update `pnpm-lock.yaml`, and verify `pnpm install --frozen-lockfile` passes while `packages/bizsim-pack/package.json` stays untouched (`R-003`).
- [x] 2.2 Create `checks/gates/yaml.ts` (`schema: 'core'` + `!!js` custom tag + unresolved-alias check; exports `parseHostYaml`, `parseHostYamlArray`, `parseYamlObject`).
- [x] 2.3 Replace the 317-line hand-written YAML scanner in `checks/gates/pack.ts` with `parseHostYamlArray` and structural row/package walkers.
- [x] 2.4 Replace `stripYamlComment` / `splitYamlFlowArray` / `decodeYamlScalar` in `checks/gates/openspec.ts` with `parseYamlObject`, and update `tests/checks/gates/openspec-flow.test.ts` error-message assertions plus multi-line flow / unicode escape assertions.
- [x] 2.5 Delete the retired round8-pack-gate-truth test file, remove it from `checks/gates/hygiene.ts` (`ROUND_TEST_ALLOWLIST`), update `tests/checks/README.md`, `docs/reference/spec-trace.md`, and `probes/analyze/defect-families.json` (preserving `roundDates`), and clean the retired inline backtick in Issue 1 AC5.

## 3. Sighting & closeout

- [x] 3.1 Real entry: run targeted gate/archive vitest suites, `pnpm verify:fast`, `pnpm openspec:check`, and `pnpm test:checks` → all PASS.
- [x] 3.2 Falsifier: verify multi-line flow, unicode escape, and anchor/alias tests failed RED on the old scanner before implementation and pass GREEN after; run `pnpm verify:closeout` and complete independent dual-axis subagent review.

## Delivery Record

- 外部行为: dev 侧 `checks/gates/pack.ts` 与 `checks/gates/openspec.ts` 改用宿主同款 `yaml`（`schema: 'core'` + `!!js`）结构化读取 `.patch.yml` 与 `.openspec.yaml`；`round8-pack-gate-truth` 迁入 `pack-gate.test.ts` 与 `zero-approval.test.ts` 后退役。
- 影响面: `package.json`, `pnpm-lock.yaml`, `checks/gates/yaml.ts`, `checks/gates/pack.ts`, `checks/gates/openspec.ts`, `checks/gates/hygiene.ts`, `tests/checks/gates/pack-gate.test.ts`, `tests/checks/gates/zero-approval.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/checks/README.md`, `docs/reference/spec-trace.md`, `probes/analyze/defect-families.json`, `_backlog/issues/2026-12-29-round4-dev-yaml-and-real-escalation.md`, `tests/contracts/dsh-plugin-lifecycle.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate YAML parsing drift / shadow parser divergence / lockfile consistency
- 选层理由: 两个改动对象都是 L0 repo gate（`checkPack` 与 `parseConformsTo`），最小真实可观察层是 `tests/checks/gates/` 单测 + `pnpm verify:closeout`（含 `verify` 与 `test:checks`）。
- 台阶: n/a
- 实际跑了什么: `pnpm install --frozen-lockfile; targeted vitest (pack-gate, zero-approval, openspec-flow, framework, repo-gates, archive-change: 6 files, 192 passed; dsh-plugin-lifecycle: 6 passed); BSIM_TEST_WORKERS=2 pnpm verify:closeout (verify --strict-warnings: 32/32 PASS; pnpm test: 401/401 files, 3814/3814 tests PASS); post-review fixes (9856d875e + 31b20c0ff): pack-gate.test.ts (14/14), verify:fast (30/30), env -u CI pnpm test:checks (126/126 files, 1097/1097 tests PASS)`
- 证据坐标: `tests/checks/gates/pack-gate.test.ts` (14 tests), `tests/checks/gates/zero-approval.test.ts`, `tests/checks/gates/openspec-flow.test.ts`, `pnpm verify:closeout`
- 先红检查: `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/gates/pack-gate.test.ts` failed RED on unmodified `checks/gates/pack.ts` (5 failed | 9 passed: multi-line flow false-fail, unicode-escaped `"conf\u0069g"` false-pass, anchor/alias false-fail, `config.plugins` treated as row, malformed YAML silent pass)
- 未执行的检查: `none`
- 删除项: deleted `checks/gates/pack.ts` 317-line hand-written YAML scanner (`BLOCK_SCALAR_HEADER_RE`, `PATCH_NAME_RE`, `ROW_ID_RE`, `TOP_LEVEL_ROW_ID_RE`, `stripUnquotedComment`, `splitFlowEntries`, `flowEntryKey`, `flowMapKeys`, `blockScalarHead`, `isRowLevelEntry`), `checks/gates/openspec.ts` 166-line YAML scanner (`stripYamlComment`, `splitYamlFlowArray`, `decodeYamlScalar`), and `tests/checks/gates/round8-pack-gate-truth.test.ts` (195L; removed from `ROUND_TEST_ALLOWLIST`)

## Deviation Register

- `tests/contracts/dsh-plugin-lifecycle.spec.ts`: `pnpm install --frozen-lockfile` pruned stale unreferenced `react-dom@18.*` from `node_modules/.pnpm`; updated `resolveReactBundle()` to resolve workspace React `^19.3.1` directly via `req(...)` matching root `package.json` and `vendor/dsh`.
