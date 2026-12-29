# Tasks

## 1. RED tests first

- [x] 1.1 Create `tests/lib/method/decode.spec.ts` covering `plainObject`, `ownProp`, `strictString`, `nonEmptyString`, `finiteNumber`, `integerInRange`, `enumOf`, `booleanField`, and `stringArray` (prototype keys, `NaN`/`Infinity`, non-objects, invalid enums, whitespace, nested `${path}[i]` errors).
- [x] 1.2 Run `tests/lib/method/decode.spec.ts` against a failing stub `packages/bizsim-pack/src/lib/decode.ts` and record exact RED failures.

## 2. Implementation & migration

- [x] 2.1 Implement zero-dep `packages/bizsim-pack/src/lib/decode.ts` (zero `node:*`, zero third-party deps, zero `ReadResult` duplication, full JSDoc).
- [x] 2.2 Migrate boundary field decoding and own-property lookups in `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, and `packages/bizsim-pack/src/cockpit/projection.ts` (preserving host-instance `isRecord`, error redactions, lint directives, and mutant anchors `M18`/`M29`/`M46`/`M47`/`M55`).
- [x] 2.3 Migrate all 9 unique tests from the retiring round8-cockpit-truth suite into `cockpit.e2e.ts`, `cockpit-process.spec.ts`, `cockpit-cases.e2e.ts`, `cockpit-charts-whatif.spec.ts`, and `cockpit-surface.spec.ts`; delete the retired file; remove from `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts`; update `packages/bizsim-pack/src/README.md`, `tests/lib/README.md`, and Issue 2 AC1–AC5.

## 3. Build, review & closeout

- [x] 3.1 Run `env -u CI pnpm build:pack`, targeted vitest suites, `env -u CI pnpm verify:fast`, and `env -u CI pnpm test:mutants -- --changed-since HEAD`.
- [x] 3.2 Generate `--review-packet`, complete dual-axis fresh-context subagent review, run single `env -u CI pnpm verify:closeout`, and archive closing Issue 2.

## Delivery Record

- 外部行为: 新增零依赖 `packages/bizsim-pack/src/lib/decode.ts` 字段解码原语（与 `read.ts` 的 `ReadResult` 严格互补），收敛 `workspace.ts`/`routes.ts`/`projection.ts` 边界字段解码与 own-property 查找，并迁入退役原 round8-cockpit-truth 套件（`ROUND_TEST_ALLOWLIST` -1）。
- 影响面: `packages/bizsim-pack/src/lib/decode.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/README.md`, `checks/gates/hygiene.ts`, `tests/lib/method/decode.spec.ts`, `tests/lib/host/host-workspace.spec.ts`, `tests/lib/README.md`, `tests/lib/cockpit/round8-cockpit-truth.spec.ts`, `tests/lib/cockpit/cockpit.e2e.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/cockpit/cockpit-cases.e2e.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `tests/contracts/cockpit-surface.spec.ts`, `_backlog/issues/2026-12-29-round4-boundary-decode-codec.md`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: loose-value-coercion / prototype-key-lookup / non-finite numeric acceptance / error-detail-leak / cycle regression
- 选层理由: 改动面在 `packages/bizsim-pack/src/` 边界解码与领域投影/路由，最小真实可观察层是 `decode.spec.ts` + `module-surface.spec.ts` + `cockpit`/`host` 回归 + `pack` closeout 档位。
- 台阶: 2
- 实际跑了什么: `env -u CI pnpm build:pack`; targeted vitest (12 files, 258/258) + `defensive-coverage.spec.ts` (6/6); `env -u CI BSIM_TEST_WORKERS=2 pnpm verify:closeout` (`verify --strict-warnings` 32/32, `test:spec` 197/197, `test:e2e` 77/77, `test:checks` 125/125 / 1,098, `test:client:whole` 7/7 / 59)
- 证据坐标: `tests/lib/method/decode.spec.ts`, `tests/contracts/module-surface.spec.ts`, `env -u CI pnpm test:mutants -- --changed-since HEAD`, `env -u CI pnpm verify:closeout`
- 先红检查: `env -u CI pnpm exec vitest run --config vitest.config.ts tests/lib/method/decode.spec.ts` failed RED against failing stub `packages/bizsim-pack/src/lib/decode.ts` (7 failed | 0 passed: `plainObject`, `ownProp`, `strictString`/`nonEmptyString`, `finiteNumber`/`integerInRange`, `enumOf`, `booleanField`, `stringArray`)
- 未执行的检查: `test:page (pre-existing React 19 UMD removal in probes/e2e/dom-replay.ts:429; zero src/client/ changes in this change; fixed in immediate follow-up tooling commit)`
- 删除项: deleted `tests/lib/cockpit/round8-cockpit-truth.spec.ts` (153L; removed from `ROUND_TEST_ALLOWLIST`) and removed ad-hoc `in`/raw `JSON.parse`/prototype-lookup patterns in `workspace.ts`, `routes.ts`, and `projection.ts`

## Deviation Register

- none: all changes follow Issue 2 AC1–AC5 and Track 2 blueprint.
