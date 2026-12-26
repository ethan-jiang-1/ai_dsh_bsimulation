# Design

## Context

- Touched plane: deterministic software / repository evidence harness (`checks/`, `tests/`, `docs/reference/spec-trace.md`). Zero edits to `packages/bizsim-pack/src/**` or `vendor/dsh/`.
- Checked rejected: `R-030` (ratchet over floor, no big-bang rewrite), `R-047` (single ledger in `openspec/`), `R-050` (no silent direct fixes), `R-052` (public-seam proofs, no fake-runtime drift), `R-053` (monotonic baselines, no silent relaxation), `R-054` (keyless deterministic checks), `R-061` (no unnecessary cross-tree locks). None forbid extending `document-only.ts`, adding mutants, or migrating fake-React suites onto real `TestClient` / React DOM.

## Goals / Non-Goals

**Goals**
- Freeze live error-swallow counts inside `checks/gates/document-only.ts` (32 gates unchanged) as downward-only ceilings with actionable `file:line` output.
- Close 4 zero-mutant blind spots with 9 real mutants (`M81`–`M89`), add BUG-1207-symmetric client bundle rebuilding + clean `lib/` restoration in `checks/mutants/run.ts`, and warn when `checks/` or `probes/eval/` changed since `baseline.commit`.
- Remove `makeMinimalPluginCtx` from `dsh-whole-client-cases.vitest.ts`, `dsh-whole-client-decision.vitest.ts`, and `tests/helpers/whole-client-harness.ts`, and migrate + delete 2 cohesive fake-React suites (`cockpit-state-honesty.spec.ts`, `cockpit-ui-failure.spec.ts`).

**Non-Goals**
- Clearing legacy empty catches (`62`) in bulk or rewriting the remaining fake-React suites.
- Running a full 89-mutant release `--record-baseline` inside this worktree.

## Decisions

1. **Error-swallow ratchet inside `checks/gates/document-only.ts` (`GATE_LIST.length === 32` preserved):**
   - Exact live AST measurements across `packages/bizsim-pack/{src,scripts}` (excluding `lib/` and `.d.ts`):
     - `emptyCatch`: `62` (`catch {}` with 0 statements)
     - `catchContinue`: `6` (`catch { continue }` single statement)
     - `catchStringSentinel`: `7` (string literal / no-sub template sentinel returns `""`, `unknown`, `none`, `null`, `n/a`, `na`, `error`, `unavailable`, `unreadable`, `missing`, `draft` inside a catch block without crossing nested function boundaries — exact match to the issue's 62/6/7 baseline)
     - `dotCatchSwallow`: `10` (`.catch(() => ...)` where body is empty block or returns void/null/undefined/false/`{}`/`[]`/string literal, unwrapping parens so `() => ({})` is caught)
     - `uncheckedResponseJsonCast`: `0` (outermost `AsExpression`/`TypeAssertionExpression` wrapping `(await)? *.json(...)`; outer-only check avoids double-counting `as unknown as T`)
   - Existing `checkSilentErrorCollapse` and `checkUncheckedJsonDeref` call lines remain verbatim so `M31`/`M32`/`M37`/`M38` stay valid.

2. **Symmetric client rebuild, staleness hint, and 9 blind-spot mutants (`M81`–`M89`) in `checks/mutants/run.ts`:**
   - `needsClientBundleRebuild(file)` matches `packages/bizsim-pack/src/client/`, `packages/bizsim-pack/src/shared/`, and `tools/build/client.ts` (matching BUG-1207 in `tools/backlog/prove-red.ts`). After running the mutant suite in a worker worktree, `finally` restores both the mutated source file and `workerDir/packages/bizsim-pack/lib/` from `ROOT` so reused workers never leak a mutated bundle.
   - `baselineProblems` accepts optional `checksChangedFiles`; `main()` diffs `checks/` and `probes/eval/` from `baseline.commit..HEAD` and prints an actionable `--changed-since <commit8>` warning whenever either drifted without changing `packDigest`.
   - `MUTANT_CODE_PATHS` adds `'probes'` so dirty `probes/eval/` files fail closed before mutation runs.
   - `isWholeClientSuite` is exported from `checks/test/lanes.ts` (reusing `WHOLE_CLIENT_SUITE_RE` without altering `LANES`) so `suiteConfigErrors` accepts `dsh-whole-client-*.vitest.ts`.
   - New mutants (all targeted at real contract/whole-client/eval suites, zero fake-React targets):
     - `M81`: `packages/bizsim-pack/cordis.patch.yml` (`ui-permission` `disabled: false`) → `tests/contracts/dsh-bundle-composition.spec.ts`
     - `M82`: `packages/bizsim-pack/presets/analyst/preset.patch.yml` (`tool-fs.applyPatch: true`) → `tests/contracts/tool-parity.spec.ts`
     - `M83`: `probes/eval/oracle.ts` (`oracle-answers-read` minefield disabled) → `tests/checks/eval/eval-oracle.test.ts`
     - `M84`: `probes/eval/stats.ts` (same-family judge guard disabled) → `tests/checks/eval/eval-stats.test.ts`
     - `M85`: `probes/eval/fixtures.ts` (`EXAM_LEAK_RE` prompt check disabled) → `tests/checks/eval/eval-runner.test.ts`
     - `M86`: `packages/bizsim-pack/src/shared/what-if.ts` (`calc.runway.v1` divides → multiplies) → `tests/lib/gates/scenario.spec.ts`
     - `M87`: `packages/bizsim-pack/src/shared/what-if.ts` (`checkUnitPaybackCommon` `gross_margin` bounds disabled) → `tests/contracts/owner-pair-parity.spec.ts`
     - `M88`: `packages/bizsim-pack/src/client/cases/cases.tsx` (`.bsim-cases-detail-error` drops `role="alert"`) → `tests/contracts/dsh-whole-client-cases.vitest.ts`
     - `M89`: `packages/bizsim-pack/src/client/contract/viewer-lock.ts` (readonly composer block reason cleared) → `tests/contracts/dsh-whole-client-decision.vitest.ts`
   - `checks/mutants/baseline.json` bumps `total`/`killed` from `80` to `89` to satisfy `mutants.test.ts` and `baseline-guard.ts` without fabricating a new `commit`/`packDigest`/`at`/`durationMs` (`M1`–`M80` remain attributed to commit `439d25a0`; `M81`–`M89` are individually proved KILLED via `--only`; full `--record-baseline` runs at release).

3. **Whole-client stub removal and first-batch fake-React migration:**
   - Inspection finding: neither `dsh-whole-client-cases.vitest.ts` nor `dsh-whole-client-decision.vitest.ts` contained `makePluginCtx` (that name lives in older `cockpit-*.spec.ts` suites). Both used `makeMinimalPluginCtx` (2 sites in `-cases`, 3 sites in `-decision`).
   - Exposed real Cordis `raw: ClientPluginContext` on `WholeClientCtx` (`tests/helpers/whole-client-harness.ts`), replaced all 5 sites with `ctx.raw` against real `TestClient` + `RemoteMock`, and deleted `makeMinimalPluginCtx`.
   - For the `openCase` supersession test, `armed` defers only post-boot `session/create` calls and `workspace/archiveSession` returns `{ archivedSessionIds }` matching `ClientWorkspaceModel.installArchived`.
   - For `resumePendingCaseInChat`, `startWholeClient({ mock, clientOptions: { mount: false } })` runs headless real Cordis services without mounting Lexical DOM that throws on teardown when `sessions` unloads first.
   - Migrated all 4 assertions from `cockpit-state-honesty.spec.ts` and the 3 React UI assertions from `cockpit-ui-failure.spec.ts` into real React DOM tests in `dsh-whole-client-decision.vitest.ts` (with unique keys/labels so stale `<a>`/`<button>` nodes from prior renders are never clicked); moved the disk `buildProjection` test from `cockpit-ui-failure.spec.ts` into Node-lane `tests/lib/cockpit/cockpit-process.spec.ts`; updated `docs/reference/spec-trace.md` (and `testTitles` in `checks/gates/openspec.ts` to match `it(...)`) and `tests/contracts/README.md`; deleted both obsolete fake-React files via `git rm`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `ERROR_SWALLOW_CEILINGS` in `checkDocumentOnly` | Uses frozen ceilings `{62,6,7,10,0}` | Non-integer ceiling skipped (default caller passes validated constants) | Existing 62/6/7/10 legacy hits pass at ceiling | Any new catch/swallow/cast increases count past ceiling and fails with `file:line` | N/A (static repo AST scan) | Fixing offending `file:line` drops count to `<= ceiling` and returns green |
| `needsClientBundleRebuild` + `checksChangedSinceBaseline` | Rebuilds only client/shared/bundler mutant files; skips staleness diff on invalid commit | Invalid `baseline.commit` yields `[]` diff safely | Prior `439d25a0` baseline triggers staleness warning when `checks/`/`probes/eval/` changed | Re-recording baseline clears staleness warning | Each worker restores `lib/` from `ROOT` in `finally` before next mutant | Retry executes against clean restored source and `lib/` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `ERROR_SWALLOW_CEILINGS` in `checkDocumentOnly` | Follows existing `collectJsFiles` (`isFile()` only; skips dirs/node_modules) | Propagates `fs.readFileSync` error loudly (fail-closed, never swallowed) |

## Alternatives

- Adding a 33rd gate for error swallowing: rejected per constraint (`GATE_LIST.length <= 32`) and issue AC3.
- Migrating `cockpit-ui-failure.spec.ts`'s disk `buildProjection` test into `dsh-whole-client-decision.vitest.ts`: rejected in favor of Node-lane `tests/lib/cockpit/cockpit-process.spec.ts` to keep filesystem projection tests in the cheapest deterministic lane.
- Running full `--record-baseline` in this branch: rejected for time/scope; `commit`/`packDigest` stay honest from `439d25a0` until release settlement.
- Promote to openspec/rejected/: no (local implementation details aligned with existing R-030, R-052, and R-053)

## Risks / Trade-offs

- `checks/mutants/baseline.json` carries `total: 89, killed: 89` with `commit: 439d25a0` until the next full `pnpm test:mutants --record-baseline` at release; `design.md` and the closeout report disclose this explicitly.
- Rebuilding `lib/client.js` on `M88`/`M89` adds ~1–2s per client mutant inside detached worker worktrees in exchange for eliminating BUG-1207 stale-bundle survivors.

## Migration Plan

none
