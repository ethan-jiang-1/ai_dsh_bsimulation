# Tasks

## 1. Script layer, small slices (each slice green and committed)

- [x] 1.1 Migrate `tools/build/client.ts`, `tools/evidence/project-session.ts`, and `tools/evidence/surface.ts` to strict `.ts` (the `snapshots/` `.mjs` is a byte-identical recorded copy of the permanent scaffold shell and is not renamed); share `tools/lib/cli-flags.ts`; register redirects in `docs/reference/surface-redirects.md` and `checks/gates/surface.ts`; verify `pnpm typecheck && pnpm lint && pnpm dup && pnpm verify:fast --strict-warnings`.
- [x] 1.2 Migrate the seven `tools/release/` scripts to strict `.ts` (manifest/artifact/vendor JSON read through `tools/lib/json.ts`); verify the release suites `tests/checks/release` stay green.
- [ ] 1.3 Migrate `tools/backlog/*.mjs` and `tools/openspec/*.mjs`; verify `tests/checks/backlog` and `tests/checks/openspec` stay green.
- [ ] 1.4 Migrate `tools/dev/*.mjs` and `tools/dev/lib/*.mjs`; verify `tests/checks/dev` stays green.

## 2. Show plane

- [ ] 2.1 Migrate `probes/analyze/`, `probes/eval/`, `probes/session/` to `.ts`; verify `tests/checks/analyze` and `tests/checks/eval`.
- [ ] 2.2 Migrate `probes/e2e/` to `.ts` without restructuring; verify `tests/checks/e2e` and a load smoke for each module.

## 3. Helpers and the child-coverage bridge

- [ ] 3.1 Type `tests/helpers/**` (JSDoc becomes real types; replace the `node:test`-only `test.after` fallback) and re-measure the downstream error count in `tests/contracts/` and `tests/lib/`.
- [ ] 3.2 Land the child-process coverage bridge (`NODE_V8_COVERAGE` inheritance + `stripTypeScriptTypes` + `ast-v8-to-istanbul` into the existing LCOV merge) with a red-first test proving a spawned CLI contributes non-zero coverage.

## 4. Remaining suite domains, one wave per domain

- [ ] 4.1 `tests/lib/run` + `tests/lib/case`; regenerate the census and compare per-file case counts.
- [ ] 4.2 `tests/lib/gates` + `tests/lib/evidence` + `tests/evidence`.
- [ ] 4.3 `tests/lib/cockpit` + `tests/lib/delivery` + `tests/lib/method`.
- [ ] 4.4 `tests/cli` (child-process e2e; confirm the bridge keeps CLI coverage).
- [ ] 4.5 `tests/hitl` + `tests/installation` + `tests/entry`.

## 5. Retirement and closeout

- [ ] 5.1 Retire the `node --test` fork in `checks/test/run.ts`; update `checks/test/lanes.ts`, `CHARTER.md` §11 (keep <= 135 lines), `docs/engineering/testing.md`, and `openspec/schemas/bizsim/schema.yaml`.
- [ ] 5.2 Clear the two temporary `.mjs` exceptions from `checks/gates/language-discipline.ts` and `docs/engineering/code-discipline.md`, leaving the three permanent exceptions, with a negative test proving any other `.mjs` fails.
- [ ] 5.3 Full chain: `pnpm verify --strict-warnings && pnpm test:coverage && pnpm test:mutants && pnpm test:client:whole && pnpm test:page && pnpm lint && pnpm dup && pnpm typecheck`; emit the Tier B remaining-uncovered-line report.

## 6. Spec delta

- [x] 6.1 `platform/distribution`: correct the two requirements that name a release tool by path and executor (`manual-facts.mjs` -> `manual-facts.ts`; `node ... market-index.mjs` -> `tsx ... market-index.ts`); scenarios carried verbatim.

## Delivery Record

- delivery: docs — this round only opens the change contract and records the measured scope; no migration wave has landed yet.
- 外部行为: none: repository tooling and tests only; no shipped package or vendor file changes.
- 影响面: `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/proposal.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/design.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/tasks.md`, `openspec/changes/ts-04b-tools-probes-and-legacy-tests-closure/.openspec.yaml`, `_backlog/issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md`
- 验收面: L0
- 证据等级: accepted-contract consistency
- 失败类: A silent coverage regression when suites leave the Node runner, and an uncommittable tree when too many files are renamed at once.
- 选层理由: The cheapest rung that can see this is the static gate chain plus the per-file LCOV comparison; a browser or model rung is blind to coverage accounting and to type erasure.
- 台阶: Rung 1 (static gates) for the migration waves; rung 2 (in-process tool execution with old/new output comparison) for `handoff` and `market-index`; rung 3 for the coverage bridge proof.
- 实际跑了什么: `pnpm typecheck` PASS; `pnpm verify:fast --strict-warnings` PASS (27 gates) at `fb951e05` and after the card update; `pnpm exec tsx -e "checkDocsLinks(...)"` reports 0 broken links; a measured Node-vs-Vitest child-coverage comparison (Node LH 89/90/123 for `args.ts`/`cli-main.ts`/`env.ts`, Vitest LH 0).
- 证据坐标: commits `fb951e05` (4A archived, green baseline) and `de23cfea` (04b scope, hazards, and bridge design recorded on the card); the reverted one-shot rename experiment is documented in the card's `## 当前情况`.
- 先红检查: The one-shot rename produced 3967 `tsc` errors across 182 files, proving the wave sizing decision; the Vitest-only child-coverage probe reported LH=0 where Node reported LH=89, proving the bridge is required before any domain moves.
- 未执行的检查: No migration wave has landed yet, so `pnpm test:coverage`, `pnpm test:mutants`, `pnpm test:client:whole`, and `pnpm test:page` have not been re-run for this change; the full `pnpm verify` including `pack-artifact`/`pack-install` is pending.

## Deviation Register

- The card's original step 3 asked to split `probes/e2e/dom-replay.mjs` into three layers while migrating it. This change migrates it without restructuring: the split is a separate refactor with its own evidence, and bundling it would enlarge an already large wave. Recorded here rather than silently dropped.