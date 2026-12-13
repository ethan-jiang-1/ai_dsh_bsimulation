# Tasks

## 1. Shared Engine & Method Registration

- [x] 1.1 Write failing unit/gate/brief contract tests for `multi-period-cashflow` calculation, conservation, `R-033` unit/currency checks, `bsim init --method multi-period-cashflow` / `calc` / `check`, and `cf.*.v1` crux refs (`tests/lib/method/multi-period-cashflow.spec.ts`)
- [x] 1.2 Implement zero-Node deterministic engine & descriptor (`packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`) and register in `shared/methods/registry.ts`
- [x] 1.3 Extract shared `checkScenarioMatrix` and `createStudioModelProjector` helpers into `lib/methods/studio-helpers.ts`, implement `lib/methods/multi-period-cashflow.ts`, register in `lib/methods/registry.ts`, and forward `model.cashflow` through `cockpit/studio.ts`

## 2. Cockpit Read-Only CashflowLab & Bilingual Copy

- [x] 2.1 Add `cashflow` and `StudioLabProps` types to `client/contract/types.ts`, symmetrical `studio.cashflow*` keys to `dictionaries-{en,zh}-intake.ts`, and token-only styles to `studio.css`
- [x] 2.2 Implement `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, register `'multi-period-cashflow'` in `STUDIO_LABS`, re-export from `decision-studio.tsx`, and add bilingual React + a11y parity tests (`tests/contracts/cockpit-studio.spec.ts`)

## 3. On-Demand Lead Skill, Snapshots & Catalog

- [x] 3.1 Add `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md` within `skillCatalogBytes <= 2200`
- [x] 3.2 Update `snapshots/session/lead-short/skill-catalog.expected.md`, `snapshots/surface/assembled.json`, `tests/contracts/carrier-consistency.spec.ts`, `docs/reference/extension-catalog.generated.md`, docs maps, and `checks/quality/coverage-baseline.json`

## 4. Sighting

- [x] 4.1 Real entry: run `bsim init --method multi-period-cashflow`, author `scenarios/timeseries.json`, run `bsim calc` & `bsim check --gate scenario`, and render `decisionDocument` in `zh` and `en`
- [x] 4.2 Falsifier: break period ending-cash conservation, omit a `Scenario Matrix` row, or mix currency/period/scale units in `basis.json` and confirm `bsim check --gate scenario` / `evaluateCashflowModel` fails red with actionable field diagnostics, then restore green

## Delivery Record

- 外部行为: 注册并端到端交付第二个确定性商业模拟方法 `multi-period-cashflow`（3–60 期现金流与多策略 TCO 引擎、`bsim` 初始化/计算/门禁/`explain`、`STUDIO_LABS` 只读 `CashflowLab` 双语视图与按需 Lead 技能）
- 影响面: `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/methods/registry.ts`, `packages/bizsim-pack/src/lib/methods/studio-helpers.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/methods/registry.ts`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/decision/studio-labs.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`, `docs/reference/extension-catalog.generated.md`, `docs/reference/spec-trace.md`, `snapshots/session/lead-short/skill-catalog.expected.md`, `snapshots/surface/assembled.json`, `checks/quality/coverage-baseline.json`, `tests/lib/README.md`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/lib/method/simulation-methods.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-surface-parity.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: multi-period cash conservation drift, currency/period-unit mismatch, Cockpit Lab dispatch/locale/a11y drift, skill catalog budget or snapshot drift
- 选层理由: In-process shared/Node specs plus React/Hooks contract harnesses directly test math conservation, CLI/gate behavior, studio projection, bilingual rendering, and skill budget without flaky live browser overhead
- 台阶: 1, 2, 3, 4
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm catalog:check`, `pnpm test:docs`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm verify --strict-warnings`
- 证据坐标: `tests/lib/method/multi-period-cashflow.spec.ts`; `tests/lib/method/simulation-methods.spec.ts`; `tests/contracts/cockpit-studio.spec.ts`; `tests/contracts/carrier-consistency.spec.ts`
- 先红检查: Tampered ending_cash conservation, omitted Scenario Matrix strategy row, pre-calc scenario check, mixed USD/CNY/scaled Basis units, and missing timeseries.json at simulated fail closed in `tests/lib/method/multi-period-cashflow.spec.ts` before green
- 未执行的检查: none

## Deviation Register

- none: implements the vertical slice specified by the Wave 3 issue and design
