# Proposal: ts-04b-tools-probes-and-legacy-tests-closure

## Why

Phase 4A (`1/2`, archived at `fb951e05`) moved the verification plane (`checks/`, `tests/checks/`, `tests/contracts/`, `tests/lib/host/`) onto strict erasable TypeScript and Vitest 4. The operate/show plane and the remaining test domains still run legacy `.mjs`: `tools/` 24, `probes/` 28, `snapshots/` 1, and 116 remaining `node:test` suites plus 20 shared helpers and 1 fixture script (193 files in total). Two temporary `.mjs` exceptions registered in Phase 0 are still open, and the test runner is still forked between `node --test` and Vitest. A measured constraint shapes this change: Node's `--experimental-test-coverage` accounts for child processes (one `bsim --help` spawn covers 89 lines of `packages/bizsim-pack/scripts/bsim/args.ts`) while the Vitest v8 provider reports zero for the same child, so retiring the dual runner without a child-coverage bridge would silently drop the host coverage baseline.

## 可观察断言

- 入口: `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- 看到: No `.mjs` remains outside the three permanent exceptions; `pnpm lint` and `pnpm dup` report zero warnings/errors and zero clones; `pnpm verify --strict-warnings` passes every gate including `surface` and `doc-maps`; `pnpm test:coverage` still passes the host (`104` files) and client (`43` files) baselines with child-process coverage accounted for; `pnpm test:mutants` kills `61/61`; the executed case count does not drop.
- 反例: A new or leftover `.mjs` outside the permanent closed set fails the language-discipline guard; an unregistered retired path fails `surface --strict-warnings`; a suite that loses cases fails the census check in `checks/test/suite-census.json`; relaxing `checks/quality/coverage-baseline.json` or `checks/mutants/baseline.json` fails `baseline-guard`.

## What Changes

- Migrate `tools/`, `probes/`, and `snapshots/` scripts to strict erasable `.ts` executed via `tsx`, clear their remaining `jscpd` clones, register every retired path in `docs/reference/surface-redirects.md` and the owning README, and prune migrated entries from `checks/quality/mjs-legacy-baseline.json`.
- Type the shared test helpers first (`tests/helpers/`), because their JSDoc types stop applying once they become `.ts` and the loss cascades into the contract and lib suites.
- Add a child-process coverage bridge so spawned product CLI runs still contribute LCOV after the suites move to Vitest, then migrate the remaining `node:test` domains (`tests/lib/`, `tests/cli/`, `tests/hitl/`, `tests/evidence/`, `tests/installation/`, `tests/entry/`) to Vitest 4 keeping `node:assert/strict` and the non-overlapping lane suffixes.
- Retire the `node --test` fork in `checks/test/run.ts`, tighten the language-discipline guard to the three permanent exceptions, update `CHARTER.md` §11, `docs/engineering/testing.md`, `docs/engineering/code-discipline.md`, and `openspec/schemas/bizsim/schema.yaml`, and emit the Tier B remaining-uncovered-line report.
- 明确不做：不触碰 `packages/bizsim-pack/**` 与 `vendor/dsh/**`（`R-001`/`R-055`）；不重写断言语义（`R-030`/`R-046`）；不把浏览器真探针塞进 `pnpm test`；不实现 Tier B 逐文件 100% 覆盖率本体（只产出缺口报告）；不拆分 `probes/e2e/dom-replay` 的分层重构。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/distribution` — two normative requirements name the release tools by path and executor; the delta corrects both to the migrated `.ts` path and `tsx` (`tools/release/manual-facts.ts`, `tsx tools/release/market-index.ts`).

## Impact

- Owner files: `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/specs/platform/distribution/spec.md`, `tools/`, `probes/`, `snapshots/`, `tests/helpers/`, `tests/lib/`, `tests/cli/`, `tests/hitl/`, `tests/evidence/`, `tests/installation/`, `tests/entry/`, `checks/test/run.ts`, `checks/test/lanes.ts`, `checks/gates/language-discipline.ts`, `checks/quality/mjs-legacy-baseline.json`, `vitest.config.ts`, `package.json`, `docs/reference/surface-redirects.md`, `docs/engineering/testing.md`, `docs/engineering/code-discipline.md`, `CHARTER.md`, `openspec/schemas/bizsim/schema.yaml`
- Compatibility: The shipped package and `vendor/dsh/` stay untouched; CLI flags, probe output, verify/JUnit report shapes, mutant IDs `M1..M61`, and every baseline file stay backwards-compatible. The two permanent `.mjs` shells and the existing `.sh` entry points keep working unchanged.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm dup`, `pnpm check:baseline-guard`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:coverage:client`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm test:mutants` (`61/61`) all pass with zero `vendor/dsh/` and zero `packages/bizsim-pack/**` diffs.

## Decomposition

- source_issue: `2026-12-07-ts-04-scripts-and-vitest-convergence`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: The card splits at the verification-plane boundary: `4A` proves the gates themselves run under TypeScript and Vitest, `4B` migrates the operate/show plane and the remaining suites and only then retires the dual runner and the temporary exceptions.
- not_split_because: Retiring the dual runner, clearing the temporary `.mjs` exceptions, and keeping the coverage baseline honest share one runner/coverage/language-discipline contract; splitting them would leave the repository enforcing two standards at once.
- landing_order: `ts-04a-checks-and-contract-vitest-convergence` (1/2) -> `ts-04b-tools-probes-and-legacy-tests-closure` (2/2)

## Change Focus

- primary owner: `tools/`, `probes/`, `snapshots/`, `tests/helpers/`, `checks/test/run.ts`
- seam: gate
- bounded question: How to migrate the remaining 193 legacy files to strict TypeScript and Vitest 4, retire the dual runner, and close the temporary `.mjs` exceptions without losing child-process coverage, cases, or mutant kills?
- adjacent contracts: `CHARTER.md` §11, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `docs/engineering/code-discipline.md`, `docs/reference/surface-redirects.md`
- evidence seam: `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants`
- not in scope: Modifying `packages/bizsim-pack/**` or `vendor/dsh/**`, implementing Tier B coverage itself, or restructuring the browser probes.
- triggered policies: `docs/engineering/code-discipline.md`, `docs/engineering/surfaces.md`, `docs/engineering/testing.md`, `docs/engineering/repo-hygiene.md`

## Approval

- none: not a protected surface (guarded `seam: gate` / `checks/gates/` requires independent `reviewer: subagent:<id>` or `review: user` at closeout)

## Routing

- class: contract
- single home: `checks/test/run.ts` & `checks/gates/language-discipline.ts`
- discovery entry: `pnpm verify --strict-warnings && pnpm test:coverage`
- earliest capture layer: `typecheck`, `oxlint`, `jscpd`, `surface`, `doc-maps`, `language-discipline`, `baseline-guard`, and the suite census