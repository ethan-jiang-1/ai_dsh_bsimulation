# Design

## Context

- Plane: deterministic software plane (`seam: gate`).
- Checked rejected: `R-053` (CI keeps `test:coverage` disabled; `test:coverage` runs manually and by default in `release:preflight`). No rejected route is reopened.
- Baseline authority: `checks/quality/coverage-baseline.json` (format 3, `branchFloor: 82`, `clientBranchFloor: 66`, `lineAllowance: 2`, `clientLineAllowance: 5`).

## Goals / Non-Goals

- Goal: Close all 34 host and 12 client errors in `pnpm test:coverage` using real behavioral tests and register all 24 previously untracked modules with `maxUncovered <= NEW_FILE_MAX_UNCOVERED` (`8` host, `12` client).
- Non-Goal: Zero production source changes, zero relaxation of existing ceilings or floors, zero `BSIM_ALLOW_BASELINE_RELAX`.

## Decisions

1. **In-process real behavior tests over mocks**: Cover `cli-main.ts` (`main(['scaffold', '--help'])` in-process so V8 collects coverage), `shell.ts` (interpreter preload flags, unreadable scripts, escaped `${...}`), `retry-breaker.ts` (`MAX_TRACKED_SESSIONS = 512` eviction, `GATE_DIFF_ERROR_HINT_THRESHOLD = 3`, unreadable `state.json`), `ingest.ts` (stored ZIP PPTX/DOCX/XLSX notices, `>500` empty directories limit), `what-if.ts` (EUR/customers units, unrecoverable payback, delta mismatches, missing columns), `trajectory-diagnose.ts` (`CommandLine`, `tool/result`, `subagent/catalog` missing log, `formatDiagnosisReport` overflow), `gates/trace.ts` (unreadable lead/work artifacts), `publish.ts` (`migrated_from` via `logs/migration.json`, unreadable invalidation marker and session log), `ask-receipt.ts` (`user-question-reply` with `selected`, `seq` watermark), `brief-crosscheck.ts` (deferred `MAJOR` finding mismatch), `studio.ts` (invalid manifest + valid manifest unmatched locator + exact/token subagent match), `pack.ts` (corrupt `VALIDATE.md` header), `write.ts`, `case-ops.ts`, `case-anchor.ts`, `document.ts`, `ledger.ts`.
2. **Narrow fault-injection test for non-POSIX-triggerable route catches**: Following the repo's existing `vi.mock` precedent (`tests/lib/gates/structure-question-throw.spec.ts`), `tests/lib/cockpit/routes-fault-injection.spec.ts` injects throws in `specimen.ts`, `process.ts`, `projection.ts`, and `pack.ts` to assert exact coded HTTP responses (`400 invalid-specimen`, `400 projection-unreadable`, `200 raw` with `X-BizSim-Export-Fallback: unreadable-state`) in `src/cockpit/routes.ts`.
3. **Real jsdom React component tests for client modules**: `tests/contracts/defensive-coverage-client.spec.ts` exercises `QuickstartDock` (receipt rendering, `bpTruncated`, synchronous workspace-switch throw), `Brief` (`useAutoBindCase` with real `decodeCasesResponse` shape, 3-attempt failure rendering `[data-bind-state="failed"]`, `onOpenCases` click, reconnect + `session/enter` recovery), `viewer-lock.ts` module-load `localStorage` deserialization via `vi.resetModules()`, `CashflowLab`, `tool-views.tsx`, `useSpecimen`, and `GuidePage`.
4. **Sorted additive-only ledger update**: Add only the 17 new host files and 7 new client files to `checks/quality/coverage-baseline.json` in sorted key order at their exact observed uncovered counts; verify zero existing entries changed via `git diff` and `pnpm check:baseline-guard -- --base HEAD`.

## Alternatives

- Relax `coverage-baseline.json` with `BSIM_ALLOW_BASELINE_RELAX`: rejected because it silently weakens regression detection on drifted modules and violates the zero-relaxation goal.
- Move `test:coverage` into CI: rejected by `R-053` due to runtime cost; manual and release-preflight coverage remains the single contract.
- Promote to openspec/rejected/: no (local test-parity work reusing existing `R-053` and `baseline-guard`)

## Risks / Trade-offs

- `tests/lib/cockpit/routes-fault-injection.spec.ts` uses `vi.mock` strictly for internal throw injection paths that cannot occur deterministically on a normal POSIX filesystem; all other coverage tests execute unmodified real modules against temp directories and real React/jsdom.
- `drifted-host-coverage.spec.ts` temporarily sets `chmod 0o000` on temp fixture files and always restores `0o600` in `finally` blocks so temp cleanup never fails.

## Migration Plan

none
