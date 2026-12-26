# Proposal: repo-test-debt-and-mutants

## Why

Repo-side evidence tooling for `2026-12-27-shape-evidence-harness` still has three concrete blind spots:
1. `checks/gates/document-only.ts` does not freeze legacy empty/continue/sentinel-string catches or block new `.catch(() => ...)` swallowers and unchecked `response.json() as ...` casts.
2. `checks/mutants/run.ts` has zero curated mutants across `presets/`+`cordis.patch.yml`, `probes/eval/{oracle,stats,fixtures}.ts`, `packages/bizsim-pack/src/shared/**`, and `packages/bizsim-pack/src/client/**` executed against real `dsh-whole-client-*.vitest.ts` suites; it also lacks symmetric client-bundle rebuilding on `src/client/**` / `src/shared/**` mutations (BUG-1207 symmetry with `tools/backlog/prove-red.ts`) and staleness hints when `checks/` or `probes/eval/` drift after the baseline commit.
3. Whole-client tests `dsh-whole-client-cases.vitest.ts` and `dsh-whole-client-decision.vitest.ts` still imported `makeMinimalPluginCtx` (5 sites; neither file used `makePluginCtx`), and two small fake-React suites (`cockpit-state-honesty.spec.ts` and `cockpit-ui-failure.spec.ts`) still rendered components through `client-hooks.ts` / `cockpit-client-fixture.ts` instead of real React DOM.

## 可观察断言

- 入口: `pnpm verify:fast` (`document-only`), `tsx checks/mutants/run.ts --only M81..M89`, and `pnpm test:client:whole`
- 看到: `document-only` enforces exact downward-only ceilings `62/6/7/10/0` across `packages/bizsim-pack/{src,scripts}`; `M81`–`M89` cover all 4 blind spots with symmetric client rebuild and `checks/`+`probes/eval/` staleness warning; `makeMinimalPluginCtx` is deleted from `whole-client-harness.ts` and `cockpit-state-honesty.spec.ts` + `cockpit-ui-failure.spec.ts` are migrated to real React DOM / Node lane and deleted.
- 反例: adding a 63rd empty `catch {}`, a 7th `catch { continue }`, an 8th sentinel-string catch return, an 11th `.catch(() => null)`, or any `response.json() as Foo` cast turns `document-only` RED with `file:line`; breaking any of `M81`–`M89` turns its owning suite RED.

## What Changes

- Extend existing `checks/gates/document-only.ts` (still 32 gates total; no 33rd gate) with `ERROR_SWALLOW_CEILINGS` (`emptyCatch: 62`, `catchContinue: 6`, `catchStringSentinel: 7`, `dotCatchSwallow: 10`, `uncheckedResponseJsonCast: 0`) and `collectErrorSwallowHits`, plus red→green unit tests in `tests/checks/gates/document-only.test.ts`.
- Extend `checks/mutants/run.ts` with `needsClientBundleRebuild` + `lib/` restore after rebuild (BUG-1207 symmetry), `checks/` + `probes/eval/` baseline staleness warning in `baselineProblems`, `'probes'` in `MUTANT_CODE_PATHS`, `isWholeClientSuite` recognition via `checks/test/lanes.ts`, and 9 new canonical mutants `M81`–`M89`. Update `checks/mutants/baseline.json` `total`/`killed` counts from `80` to `89` (preserving prior full-run `commit`/`packDigest`/`at`/`durationMs` honestly).
- Update `checks/gates/openspec.ts` `testTitles` to recognize `it(...)` in `.vitest.ts` suites alongside `test(...)` so `docs/reference/spec-trace.md` can trace real whole-client suites.
- Replace all 5 `makeMinimalPluginCtx` call sites in `tests/contracts/dsh-whole-client-cases.vitest.ts` (2) and `tests/contracts/dsh-whole-client-decision.vitest.ts` (3) with real Cordis `ctx.raw` from `TestClient`, and delete `makeMinimalPluginCtx` from `tests/helpers/whole-client-harness.ts`.
- Migrate `cockpit-state-honesty.spec.ts` (4 tests) and the 3 React UI tests from `cockpit-ui-failure.spec.ts` to real React DOM in `tests/contracts/dsh-whole-client-decision.vitest.ts`, migrate the disk-projection test from `cockpit-ui-failure.spec.ts` to `tests/lib/cockpit/cockpit-process.spec.ts`, update `checks/gates/openspec.ts` `testTitles` to match `it(...)`, update `docs/reference/spec-trace.md` and `tests/contracts/README.md`, and `git rm` both replaced fake-React files.
- 明确不做：不新增第 33 道 gate；不一次清零 62 处存量空 `catch {}`；不一次性重写全部 18 套 fake-React 套件；不伪造 full `--record-baseline` 的 `commit`/`packDigest`；不修改 `vendor/dsh/`；不归档本 change（留待 master 终验）。

## Capabilities

### New Capabilities

none

### Modified Capabilities

none

## Impact

- Owner files: `checks/gates/document-only.ts`, `checks/gates/openspec.ts`, `checks/mutants/run.ts`, `checks/mutants/baseline.json`, `checks/test/lanes.ts`, `tests/helpers/whole-client-harness.ts`, `tests/contracts/dsh-whole-client-cases.vitest.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `docs/reference/spec-trace.md`, `tests/contracts/README.md`
- Compatibility: existing `document-only` rules (`M31`/`M32`/`M37`/`M38`), existing `baseline-guard` monotonic checks, and `LANES` discovery stay intact (`isWholeClientSuite` does not alter `LANES` membership).
- Acceptance: `AC3` of `2026-12-27-shape-evidence-harness`.

## Decomposition

- source_issue: `2026-12-27-shape-evidence-harness`
- change_count: 4
- this_change: 4/4
- carried_issues: none
- why_this_many: 4 independent repo-side evidence surfaces (`closeout-review-binding`, `eval-organic-and-explain`, `eval-blind-ab-and-e2e`, `repo-test-debt-and-mutants`), all `skip_specs: true`.
- not_split_because: error-swallow ratchet, blind-spot mutants, and first-batch fake-React/stub removal share one repo-side test-truth and gate AC (`AC3`).
- landing_order: `closeout-review-binding` → `eval-organic-and-explain` → `eval-blind-ab-and-e2e` → `repo-test-debt-and-mutants`

## Change Focus

- primary owner: `checks/gates/document-only.ts`, `checks/mutants/run.ts`, `tests/contracts/`
- seam: gate
- bounded question: can repo-side error swallowing, zero-mutant blind spots, and first-batch fake-context/fake-React debt be closed down monotonically without adding a 33rd gate or big-bang rewriting 18 suites?
- adjacent contracts: `checks/gates/index.ts` (32-gate ceiling), `checks/quality/baseline-guard.ts`, `checks/test/lanes.ts`, `docs/reference/spec-trace.md`
- evidence seam: `tests/checks/gates/document-only.test.ts`, `tests/checks/quality/mutants.test.ts`, `checks/mutants/run.ts --only`, `tests/contracts/spec-trace.spec.ts`, `pnpm test:client:whole`
- not in scope: clearing the 62 legacy empty catches, migrating the remaining 16 fake-React suites, changing `packages/bizsim-pack/src/**`, running release `--record-baseline`
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/agent-eval-and-harness.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/document-only.ts` + `checks/mutants/run.ts` + `tests/contracts/dsh-whole-client-*.vitest.ts`
- discovery entry: `pnpm verify:fast`, `tsx checks/mutants/run.ts`, `pnpm test:client:whole`
- earliest capture layer: `tests/checks/gates/document-only.test.ts` + `tests/checks/quality/mutants.test.ts` + `whole-client` Vitest project
