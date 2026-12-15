# Design

## Context

- Touched DSH plugin plane: deterministic software plane (`scaffold/templates/run/bin/bsim.mjs`, `scripts/bsim/commands/ledger.ts`, `src/lib/ledger.ts`, `src/shared/contracts.ts`, `src/lib/state.ts`).
- Native DSH seams reused: case-local CLI wrapper resolution under `$DSH_HOME/profiles/*/node_modules/dsh-bizsim-pack`, single-writer lock (`withLock` + `writeTransaction`), and shared pure DTO contract (`src/shared/contracts.ts`) compiled identically by host and client.
- Checked rejected: R-001, R-019, R-020, R-024, R-026, R-027, R-028, R-030, R-049

## Goals / Non-Goals

- Goals:
  1. Unblock cross-minor same-schema case recovery and inspection (`accept-pack`, `migrate-case`, `status`) at `bin/bsim.mjs` while preserving exit-127 failure on all non-allowlisted commands until `accept-pack` is explicitly recorded.
  2. Provide atomic `call_id` idempotency inside `appendDecision` and `bsim decide --call-id <id>` stored in the machine-first note prefix (`call_id=<id>`) so 8-column `DECISIONS.md` grammar remains untouched.
  3. Unify `RunPhase`/`RunStatus` in `shared/contracts.ts` with `PHASES`/`STATUSES` in `state.ts` without breaking `tests/contracts/module-surface.spec.ts`.
- Non-Goals:
  - Do not auto-accept drifted packs on ordinary writes or during `--which` without a subcommand.
  - Do not introduce a second state file, per-turn lease, or `commit_id` crash protocol.

## Decisions

1. **Allowlisted compatibility fallback in `bin/bsim.mjs`**:
   - Extract effective subcommand: if `args[0] === '--which'`, use `args[1]` (so bare `--which` keeps failing closed on version mismatch as pinned by `tests/cli/resolver.e2e.ts`); otherwise use the first non-flag argument `args[0]`.
   - Only when `COMPAT_FALLBACK_VERBS.has(subcommand)` (`accept-pack`, `migrate-case`, `status`) and exact version matches fail while `$DSH_HOME/profiles/*` has installed packs, deterministically prefer `bizsim` (then alphabetical profile name) and invoke that installed CLI; `assertAgentPack` inside `scripts/bsim/commands/*.ts` still enforces schema range & unaccepted write guards!
2. **Machine-first `call_id` idempotency in `appendDecision`**:
   - Validate `callId` against `/^[A-Za-z0-9._:@/-]{1,128}$/` (no spaces, pipes, semicolons, or control characters).
   - Inside `withLock`, inspect `decisionRows(runDir)` via `decisionNoteValue(row.note, 'call_id')`. Because `facts[]` (`basis_digest`, `candidate_drafting`, `call_id`) are emitted before free-text user `note`, `decisionNoteValue` always reads the machine-authored token first (`R-030`).
   - If a matching row exists: verify `existing.type === type` and `existing.option === option` (plus matching normalized `candidate`/`candidates` when provided) and return `existing.id` without appending or mutating `state.json`; on mismatch throw an explicit conflict error.
3. **Single source of truth for `RunPhase` / `RunStatus`**:
   - Define `RUN_PHASES` and `RUN_STATUSES` constants in `packages/bizsim-pack/src/shared/contracts.ts` matching `state.ts`, and alias `PHASES = RUN_PHASES` and `STATUSES = RUN_STATUSES` in `state.ts` while keeping `tests/contracts/module-surface.spec.ts` exports unchanged.

## Alternatives

- **Relax version matching globally in `bin/bsim.mjs`**: Rejected because ordinary writes (`decide`, `advance`, `check`) would silently run on unaccepted drifted packs, violating `R-028` and bypassing explicit `bsim accept-pack`.
- **Add a 9th `call_id` column to `DECISIONS.md`**: Rejected because existing cases and `parseDecisionRows` / G1–G21 grammar fixtures expect the 8-column table; machine-first note prefix `call_id=<id>` stays 100% backward compatible.
- Promote to openspec/rejected/: no (reusing existing `R-028` explicit accept-pack invariant and 8-column `DECISIONS.md` contract without introducing a new architecture fork)

## Risks / Trade-offs

- If an older case directory already has stale `bin/bsim.mjs` copied at `0.6.1`, `bsim migrate-case` or explicit `BSIM_PACK` remains available, and any newly created/migrated case receives the allowlist-aware `bin/bsim.mjs`; host `accept-pack` / `status` invoked via installed CLI works immediately regardless.
- Updating `expectedRunCliMjs()` automatically validates `bin/bsim.mjs` against the updated scaffold template in `egress.ts` and `resolver.e2e.ts`.

## Migration Plan

none (zero breaking change to existing `v7..v12` run bundles; `--call-id` is strictly optional).
