# Design

## Context

- Touched planes: deterministic software host guard (`ctx.tools.guard()`), shared shell parser, and test-harness verification over real `/bin/bash -c` and Cordis `ToolExecutionPipeline`.
- Checked rejected: `R-001`, `R-006`, `R-007`, `R-008`, `R-009`, `R-014`, `R-016`, `R-017`, `R-019`, `R-020`, `R-023`, `R-034`, `R-035`, `R-059` (and `openspec/triggers.md` `T-030`, `T-032`).
- Existing host entry `packages/bizsim-pack/src/host/typed-tools.ts` already uses `ctx.tools.guard()` and `resolveCallerPreset(ctx, exec.agent)`, proving the pattern works cleanly across strict Cordis plugin fibers without modifying `vendor/dsh/` (`R-001`).

## Goals / Non-Goals

- Goals:
  - Eliminate peer-plugin bypass of host fences (`tools/pre-execute` `{ prepend: true }` allow) by running one monotonic `ctx.tools.guard()` registration inside `ctx.inject(['tools'], ...)` with synchronous `evaluateHostToolGuard(ctx, exec, state)`.
  - Enforce 5-role read/write containment (`analyst`, `critic`, `panelist`, `validator`, `lead`), including PEV-A and PEV-C `EXECUTE.md`/`VALIDATE.md` boundaries, `panelist` single-verdict isolation and blind sibling reads, fail-closed `apply_patch` for restricted workers, and pre-H2 `FINAL.md`/`present` blocking anchored to `structure.ts`'s `reviewed`+`candidate_disposition` predicate.
  - Close the empirical Bash `ParseGap` false negatives (initial `12 FN` + post-review bundled `cp -af`, `env -i`, subshells `(cd ...)`, `python3 -m json.tool -`, `sed s///iw`/`-f`, and Lead `cp -t`/`pushd`/`cd . >`) and false positives (`echo`/`printf` redirects + `-mjson.tool`) in `shell.ts` + `egress.ts` against real `/bin/bash -c` SHA-256 verification.
- Non-Goals:
  - Do not double-register `tools/pre-execute` alongside `ctx.tools.guard()`.
  - Do not rewrite `human/ANSWERS.json` storage location (`T-032`).
  - Do not restrict non-worker root `lead` sessions from normal working edits (`notes-round-1.md`, `basis/`, `assessment/`, etc.) unless touching protected HITL/state files, `VALIDATE.md`, `panel/verdicts/*.json`, or pre-H2 `FINAL.md`.

## Decisions

1. **Single monotonic `ctx.tools.guard()` in `role-guard.ts` + `index.ts`**:
   - DSH `vendor/dsh/packages/core/tools/src/pipeline.ts` runs all `ctx.tools.guard()` callbacks synchronously AFTER `tools/pre-execute`, monotonically denying if any guard returns `{ reason, info }`, and disposes cleanly with the child plugin fiber.
   - Entire `evaluateHostToolGuard` runs inside `try/catch`, failing closed with `BIZSIM_EGRESS_FAIL_CLOSED` and logging via `emitHostTrace(ctx, 'bizsim:egress', 'warn', ...)` without mutating tool results (`R-006`).
2. **Same-source H2 & PEV-C predicates**:
   - `isFinalH2Unlocked(caseDir)` calls `readJsonObject(caseDir, 'state.json')` and `hasDecisionTypeAt(caseDir, 'candidate_disposition', ['reviewed', 'validated'])` for `state.phase ∈ ['reviewed', 'validated', 'closed']`, mirroring `packages/bizsim-pack/src/lib/gates/structure.ts` so no-candidate `finalize` at `reviewed` works without deadlocking.
   - `PEV_VALIDATE_RE` and `PEV_EXECUTE_RE` match both root `pev/<lane>/iter-<n>/...` (PEV-A) and `candidates/<id>/pev/c/iter-<n>/...` (PEV-C) from `packages/bizsim-pack/src/lib/gates/pev.ts`.
3. **Unwrapping DSH `present` payload (`files: [{ path }]`) & worker `apply_patch`**:
   - Extract paths from `args.files[].path` per `vendor/dsh/packages/deliverables/tool-present/src/index.ts` (falling back to `argPathsOf('present', args)`).
   - For restricted worker roles (`analyst`, `critic`, `panelist`, `validator`, or `origin === 'subagent'` with unknown preset), `apply_patch` with zero extractable file headers fails closed with `BIZSIM_ROLE_WRITE_SCOPE`.
4. **Session-scoped `panelist` verdict ownership**:
   - Track `Map<string, string>` mapping `sessionId -> canonicalPath` on the first valid `panel/verdicts/<lens>.json` write (cleared on fiber dispose); block reads of `panel/verdicts` directory or any sibling verdict file (`BIZSIM_PANELIST_BLIND_READ`), and block overwrites targeting another `<lens>.json` (`BIZSIM_ROLE_WRITE_SCOPE`).
5. **5-point `ParseGap` closure in `shell.ts` + `egress.ts`**:
   - Support POSIX `<>` read-write redirection in `REDIRECT_TOKEN` and `redirectTargets()`; extract `sed w\s*` targets in `shellWriteTargets()`.
   - Evaluate resolved targets before literal-mention short-circuits so `cd <dir> && cp ... ../state.json`, `cp work/../state.json`, `cp ... <RUN>/state.json`, recursive `cp -a work/. .` onto case root, `python3 -m json.tool` / `zipfile` / `tarfile` write modes, and `sed -n '1wstate.json'` are caught while benign `echo "see state.json" > work/summary.md` is allowed.

## Alternatives

- Keep `ctx.on('tools/pre-execute')` or run both `tools/pre-execute` and `ctx.tools.guard()`: rejected because `tools/pre-execute` is trivially overridden by peer `{ prepend: true }` listeners and dual hooks split error attribution.
- Restrict `FINAL.md` unlocking to `phase === 'validated' || phase === 'closed'` only: rejected because `deliver/SKILL.md` and `structure.ts` allow no-candidate `finalize` to record H2 `candidate_disposition` and write `FINAL.md` at `reviewed`.
- Move `human/ANSWERS.json` out of `<runDir>`: rejected per `T-032` and `R-009` stability across 150+ references.
- Promote to openspec/rejected/: no (all architectural invariants already live in R-006, R-014, R-020, R-023, R-059, T-032)

## Risks / Trade-offs

- **Risk**: Existing mock-context unit tests (`tests/hitl/egress.spec.ts`, `tests/hitl/hitl.spec.ts`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-trace-log.spec.ts`) stubbed only `on('tools/pre-execute')` without `inject(['tools'], ...)`.
  - **Mitigation**: Update those test stubs in the same change while preserving every exact `docs/reference/spec-trace.md` test title.
- **Risk**: `apply_patch` or `write` inside `dsh-agent-loop-host.spec.ts` runs root turns with `agentPreset: undefined`.
  - **Mitigation**: Only non-subagent `lead` or unset-origin root sessions permit unconstrained non-protected case edits (while still enforcing HITL/state files, `VALIDATE.md`, `panel/verdicts/*.json`, and pre-H2 `FINAL.md`); any `origin === 'subagent'` with unknown preset fails closed on writes.

## Migration Plan

- none (runtime enforcement change only; existing cases and CLI schemas stay unchanged).
