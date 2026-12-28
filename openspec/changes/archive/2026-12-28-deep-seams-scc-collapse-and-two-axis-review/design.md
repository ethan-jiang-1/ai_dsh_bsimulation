# Design

## Context

- Touched plane: deterministic software plane + repo review/method tooling (`skip_specs: true`).
- Checked rejected: `R-001` (`vendor/dsh/` strictly read-only), `R-054` (no-key eval stays explicit `BLOCKED` when claiming behavior changes, never silent pass or `n=1` ship gate), `R-060` (do not widen static Bash emulation — `tool-trace-rules.ts` is a pure move with zero new shell branches), `R-062` (no natural-language prose regex gate; rely on `dsh-prose-standard` & `dsh-trim-cot-leakage` during review).

## Goals / Non-Goals

- Goals: 0 value SCCs in `src/lib/`; 0 `src/lib/ -> ../host|cockpit|client/` edges; aligned `brief.ts` facade; Dual-Axis Fresh-Context Review packet; durable lessons in `issues-to-openspec.md`, `code-discipline.md`, `evaluation.md`, and `AGENTS.md`.
- Non-Goals: no `state.json` behavior change, no `vendor/dsh/` touch, no `probes/eval/oracle.ts` touch, no 33rd gate (`GATE_LIST <= 32`).

## Decisions

1. **`state-core.ts` extraction + `state.ts` re-export facade**: Moves every non-`deriveCompass` symbol out of `state.ts` so `state.ts` only owns `mutateStateWithAudit`, `mutateState`, `writeCurrent`, and `AuditAppend` while preserving `export * from './state-core.ts'`. Rewiring 42 `src/lib/` importers breaks the 38-file value SCC cleanly.
2. **Break `gates/read-state.ts <-> gates/record.ts` and remaining 15-file cycle**: `gates/read-state.ts` imports `recordSchemaVersionOf` directly from `../state-core.ts`; 8 read-only `ledger.ts` callers (`gates/{structure,frame,review,authorize,final,assessment}.ts`, `run-question.ts`, `research.ts`) import directly from `decisions.ts`; `trace-read.ts` holds pure read-only trace/child-session helpers (re-exported from `trace.ts`) for `gates/{pev,trace}.ts` and `trajectory-diagnose.ts`.
3. **`tool-trace-rules.ts` pure leaf**: Moves pure path/command/fishing rules (deps only `./shell.ts` and `./value.ts`) into `src/lib/tool-trace-rules.ts` and re-exports them from `src/host/trace-log.ts`.
4. **Explicit projector DI in `trajectory-diagnose.ts`**: Removes static `../cockpit/{process,studio}.ts` imports; `checkProjectionConsistency` runs process/studio checks only when `options.buildProcess` / `options.buildStudio` is provided. `probes/analyze/trajectory.ts` and `tests/lib/evidence/trajectory-diagnose.spec.ts` inject real `buildProcessDetail` / `buildStudioDetail`. `probes/eval/oracle.ts` stays untouched (reads `diag.smells` only).
5. **Dual-Axis Fresh-Context Review in `closeout.ts#renderReviewPacket`**: Splits the flat checklist into Axis 1 (`Spec & Behavioral Truth`, `<= 400 words`) and Axis 2 (`Engineering Standards & Code Smells`, `<= 400 words`), keeping `VERDICT: APPROVED | CHANGES REQUESTED` and `R-050`/`R-062` checks.
6. **Invariants live inside `tests/contracts/module-surface.spec.ts`**: Uses TypeScript AST (`ts.createSourceFile`) to verify 0 static value cycles (Tarjan SCC, ignoring `import type` / type-only specifiers) and 0 reverse edges from `src/lib/` into `host`/`cockpit`/`client`. Keeps `GATE_LIST <= 32`.

## Alternatives

- Dynamic `import()` inside `state.ts` or `trajectory-diagnose.ts`: rejected because runtime lazy imports hide layering violations from static graphs and force async signatures on sync callers.
- Adding a 33rd gate in `checks/gates/`: rejected to avoid gate sprawl; `tests/contracts/module-surface.spec.ts` already owns module-surface invariants.
- Promote to openspec/rejected/: no (local structural refactoring and review-template upgrade; durable Replace, Don't Layer rule will be promoted in Wave 4)

## Risks / Trade-offs

- Missing a caller expecting `trajectory-diagnose.ts` to run `buildProcess`/`buildStudio` by default: mitigated by auditing all `diagnoseRun` callers and injecting real projectors in `probes/analyze/trajectory.ts` and `tests/lib/evidence/trajectory-diagnose.spec.ts`.
- `checks/gates/openspec.ts` regex lookup for `SUPPORTED_SCHEMA_MIN` and `checks/mutants/run.ts` M76/M77 paths: updated atomically and verified by targeted mutant runs (`M76`/`M77`/`M78`).

## Migration Plan

none (`state.ts` and `host/trace-log.ts` preserve full export surfaces).
