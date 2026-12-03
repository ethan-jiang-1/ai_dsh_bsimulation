# Design

## Context

- Owner: `packages/bizsim-pack/scripts/bsim/commands/check.mjs` and `packages/bizsim-pack/scripts/bsim/cli.mjs` (deterministic software plane).
- Lock primitive: `packages/bizsim-pack/src/lib/state.mjs::withLock` already serializes every other case-bundle writer (`advance`, `decide`, `block`, `research`, `accept-pack`, `archive`, `restore`, `purge`) using `BSIM_LOCK_WAIT_MS` and readable error messages.

## Goals / Non-Goals

- Goal: Serialize failing `bsim check` writes to `logs/checks.md` under `withLock(runDir, ...)` and align `--help`/`docs/architecture/run-state.md` wording with reality.
- Non-Goal: Do not lock on passing checks (keeps normal gate checks fast and read-only) and do not remove failure audit logging.

## Decisions

- Wrap only `appendCheckLog(runDir, ...)` inside `withLock(runDir, ...)` on the failure path in `check.mjs`. If `withLock` throws on timeout or fs error, existing `try/catch` reports `bsim: could not append the check audit row: ${error.message}` to stderr and still exits `1` (the gate failure code), preserving `tests/cli/commands.spec.mjs` semantics.
- Replace `"Checkers are read-only."` in `cli.mjs` with `"The CLI is the only writer of state.json; failing checks append to logs/checks.md under the run lock."`.

## Alternatives

- Make `bsim check` strictly read-only unless `--record` is passed: rejected because CHARTER §5 requires every failed check to leave a durable artifact without extra flags.
- Acquire `withLock` before `runGate`: rejected because passing checks should remain read-only and never block behind a lock holder.

## Risks / Trade-offs

- A failing `bsim check` executed while a long writer holds `.bsim.lock` past `BSIM_LOCK_WAIT_MS` will skip appending the audit row and emit a clear stderr diagnostic instead of silently bypassing the lock.

## Migration Plan

- none
