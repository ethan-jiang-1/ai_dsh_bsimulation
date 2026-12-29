# Design

## Context

- Plane: deterministic software plane (tests, hygiene allowlist, defect-family asset pointers, and engineering loop docs only; zero edits to `packages/bizsim-pack/` or `vendor/dsh/`).
- Checked rejected: R-047, R-048, R-049, R-050, R-052, R-053, R-061, R-063
- Starting point after Change 1/2 (`2026-12-29-openspec-gate-ceremony-trim`):
  - `checks/gates/hygiene.ts` `ROUND_TEST_ALLOWLIST` holds **28 files** (3 retired in Tracks 1–2 from the original 31).
  - The 6 core non-`checks/` coverage/internals/edge-path padding suites total **4,034 gross LOC**.
  - 0 of the 89 mutants in `checks/mutants/run.ts` and 0 rows in `docs/reference/spec-trace.md` reference any of the 23 retiring files.

## Goals / Non-Goals

- Goals:
  - Retire 17 `roundN-*` files (28 → **11** entries in `ROUND_TEST_ALLOWLIST`, **-64.5%** vs original 31) with 100% of unique public-seam assertions migrated to owning domain suites.
  - Delete the 6 core coverage/internals/edge-path padding suites (4,034 gross LOC) after migrating only unique reachable public-seam assertions (target net cut >= 2,000 LOC).
  - Strictly preserve Vitest `node` vs `client` project classification (`CLIENT_PROJECT_IMPORT_RE` in `checks/test/lanes.ts`) — never pull `/src/client/` imports into a `node` suite.
  - Repoint all live cross-references (`repo-gates.test.ts`, `docs/engineering/testing.md`, `probes/analyze/defect-families.json`, `tests/{checks,contracts,lib}/README.md`) and document `T-028` periodic subtraction cadence in `docs/engineering/dev-loop.md`.
  - Pass `pnpm verify:closeout` and full `pnpm test:mutants` with 0 SURVIVED and zero baseline relaxation.
- Non-Goals:
  - Do not touch `tests/helpers/real-react.ts` suites (11 real-React 19 suites).
  - Do not delete the 11 retained `ROUND_TEST_ALLOWLIST` entries (including `round2-gate-totality.spec.ts` pinned by `CHARTER.md:24` and `round2-parser-budgets.e2e.ts` cited in `ingest-pdf.ts:469`).
  - Do not retire the 3 optional smaller `*-edge-paths` files (`host-workspace-edge-paths`, `retry-breaker-edge-paths`, `pack-accept-edge-paths`) in this change.

## Decisions

### 1. 17 Retired `roundN-*` Files → Owning Domain Suites (AC2: Allowlist 28 → 11)

- **Batch 2A (`tests/checks/`, 3 files, 581L)**:
  - `round8-closeout-proof-truth.test.ts` (deleted) → `closeout-receipt.test.ts` (tests 1,2,7), `prove-red.test.ts` (tests 3,4,5), `closeout.test.ts` (test 6)
  - `round8-eval-report-truth.test.ts` (deleted) → `eval-runner.test.ts` (tests 1,4,5,7,9), `eval-stats.test.ts` (tests 2,3,6,8)
  - `round8-rule-enforcement.test.ts` (deleted) → `coverage-gate.test.ts` (tests 1,5,7), `charter-detectors.test.ts` (tests 2,3,4), `complexity.test.ts` (test 6), `openspec-flow.test.ts` (test 8 `删除项` gate)
- **Batch 2B (`tests/hitl/`, `tests/lib/host/`, `tests/lib/run/`, 9 files, 958L)**:
  - `round8-shell-guard.spec.ts` (deleted) → `egress.spec.ts` (1–3), `host-role-guards.spec.ts` (4–6), `host-workspace.spec.ts` (7), `workspace-resolve.spec.ts` (8 merged)
  - `round9-harness-audit.spec.ts` (deleted) → `host-role-guards.spec.ts`
  - `round2-takeover-journal.spec.ts` (deleted) → `host-workspace.spec.ts`
  - `round2-containment-residuals.spec.ts` (deleted) → `case-export.spec.ts` (1 unique collision cases), `case-tar.spec.ts` (2)
  - `round2-question-roundtrip.spec.ts` (deleted) → `run.spec.ts`
  - `round2-read-containment.spec.ts` (deleted) → `read.spec.ts` (unique canonical symlink read)
  - `round2-rerun-transaction.spec.ts` (deleted) → `commands.spec.ts` (1–2, shared `seedReviewedCase`)
  - `round2-writer-roundtrip.spec.ts` (deleted) → `commands.spec.ts` (1–2, single helper)
  - `round8-ingest-truth.spec.ts` (deleted) → `session-log.spec.ts` (1,5), `ingest.spec.ts` (2,3,4 reusing `buildZip`,7,8), `trace.spec.ts` (6)
- **Batch 2C (`tests/lib/{gates,method,cockpit}/`, 5 files, 866L — preserving `node` vs `client` projects)**:
  - `round2-brief-roundtrip.spec.ts` (deleted) → `artifact-gates.spec.ts` (1), `brief-parser.spec.ts` (2)
  - `round8-state-gates-truth.spec.ts` (deleted) → `transaction-matrix.spec.ts` (1), `gates.spec.ts` (2), `artifact-gates.spec.ts` (3–6), `commands.spec.ts` (7), `state-sequence-invariants.spec.ts` (8)
  - `round1-numeric-truth.spec.ts` (deleted) → `owner-pair-parity.spec.ts` (`client`: `'0b10'` 1-liner), `multi-period-cashflow.spec.ts` (`node`: `1e307` overflow), `calc.spec.ts` (`node`: `formulaUnitError` + tests 2–6)
  - `round2-projection-truth.spec.ts` (deleted) → `projection-v9.spec.ts` (`node`: 1,3,4,6), `cockpit-process.spec.ts` (`client`: 2,5 incl. `deriveCaseSituation`)
  - `round1-artifact-grammar-gates.spec.ts` (deleted) → `artifact-gates.spec.ts` (`node`: 1,2,4,5, host part of 6), `owner-pair-parity.spec.ts` (`client`: `toString` 1-liner), `document.spec.ts` (`node`: 3), `scenario.spec.ts` (`node`: 7)

### 2. 6 Core Padding Suites Deleted After Public-Seam Migration (AC3: 4,034 gross LOC)

- `defensive-coverage-client.spec.ts` (1,309L, `client`, deleted) → migrate Tests 5+6a (`cockpit-documents.spec.ts`), Test 6b (`cockpit-charts-whatif.spec.ts`), Test 8 (`cockpit-client-interactions.spec.ts`), Tests 3+10 (`cockpit-cases-client.spec.ts`).
- `defensive-coverage.spec.ts` (706L, `node`, deleted) → migrate Test 6 BUG-1005 (`transaction-matrix.spec.ts`), Test 2 tail (`decision-idempotency.spec.ts`), Test 3 `initRun` `EACCES` cleanup (`run.spec.ts`).
- `drifted-host-coverage.spec.ts` (838L, `node`, deleted) → migrate `readGateStreakHint` (`host-reanchor-and-breaker.spec.ts`), `rotateRunIterationDirs` collision/non-regular snapshot (`transaction-matrix.spec.ts`).
- `render-and-diff-coverage.spec.ts` (522L, `node`, deleted) → migrate closed-run write refusals (`artifact-gates.spec.ts`), directory-swapped `logs/asks*` refusal (`ask-receipts.spec.ts`).
- `lock-internals.spec.ts` (499L, `node`, deleted) → migrate Test 11 parts 1/2/4 + Test 13 + Test 14 + Test 15 public contracts (`run.spec.ts`).
- `egress-edge-paths.spec.ts` (160L, `node`, deleted) → migrate Test 4 + Tests 9–15 (7 fail-closed shell bypass matrices) into compact table-driven tests (`egress.spec.ts`).

### 3. Cross-Reference Repoints & `T-028` Cadence (AC4)

- Repoint `tests/checks/gates/repo-gates.test.ts:1182`, `docs/engineering/testing.md:199`, `probes/analyze/defect-families.json` (7 asset entries, `roundDates` untouched), `tests/checks/README.md`, `tests/contracts/README.md`, and `tests/lib/README.md`.
- Add `Periodic subtraction sweep (T-028).` to `docs/engineering/dev-loop.md` under `## Rule metabolism, Stress-test & Strip, and KV Cache`, preserving required tokens (`收口 / 告一段落`, `one active OpenSpec change at a time`, `pnpm verify --strict-warnings`).

## Guard Decision Table

Not applicable as a new guard: this change shrinks `ROUND_TEST_ALLOWLIST` (tightening `R-063` enforcement from 28 → 11 allowed legacy files) without changing any allow/deny rule semantics or baseline thresholds.

## Alternatives

- Keep the 23 files and suppress warnings — rejected because it leaves dead V8 padding and wave-named test sprawl (`R-063`).
- Move all tests into a single `node` file per directory — rejected because importing `/src/client/` flips Vitest suites into `jsdom`.
- Promote to openspec/rejected/: no (executes existing R-063 and T-028 subtraction rules without adding a new rejected route)

## Risks / Trade-offs

- Risk: subtle assertion loss during migration or `node` suite flipping to `client`.
  - Mitigation: read every source file before migrating, verify Vitest `|node|` vs `|client|` project tags in test output, run independent dual-axis review, and execute full `verify:closeout` + full `pnpm test:mutants` (89 mutants).

## Migration Plan

none

## Open Questions

none
