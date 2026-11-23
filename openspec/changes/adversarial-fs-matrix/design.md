# Design

## Context

Changes 1/3 (`case-io-domain-linter`) and 2/3 (`case-operation-skeletons`) centralized case-domain containment, `O_NOFOLLOW` appends, `withCaseMove`, `withExternalCaseOutput`, `transferCaseIdentity`, and `destructive: true` guards. Change 3/3 builds an automated regression shield (`skip_specs: true`) that enumerates live registries (`COMMANDS`, `GATES`, cockpit routes) rather than hardcoded lists so future additions stay covered automatically.

## Goals / Non-Goals

- **Goals**:
  - Dynamically enumerate every key of `COMMANDS` in `packages/bizsim-pack/scripts/bsim/cli.mjs` and assert every command is tested under missing/hostile targets, ambient `DSH_HOME`/`BSIM_WORKSPACE` canaries, and byte-hash integrity verification.
  - Assert symmetric refusal matrices across sibling command pairs (`archive`/`restore`/`purge`, `adopt`/`migrate-case`/`import`, `export`/`pack --out`, `clean`/`uninstall`).
  - Dynamically enumerate every gate in `GATES` (`check.mjs`) and read-only cockpit routes (`cockpit/routes.mjs`) against corrupted JSON, symlinked files/parents, non-directory paths, and out-of-bounds targets, asserting fail-closed structured rejections without uncaught crashes.
  - Keep `packages/bizsim-pack/src/` and `packages/bizsim-pack/scripts/` untouched inside this change (`skip_specs: true`). If the matrix uncovers a live bug, file an independent `BUG-*` card via `_backlog/methods/bug-fix.md` (`prove-red`).
- **Non-Goals**:
  - Editing product code (`src/` or `scripts/`) under this change.
  - Adding `ReadResult` or TypeScript `strictNullChecks` ratchets (Issue 2).

## Decisions

1. **Split by lane rule (`tests/README.md`)**: keep process-spawning CLI chaos + sibling differential assertions in `tests/cli/` (`*.e2e.mjs`), and keep in-process gate + cockpit route adversarial checks in `tests/lib/gates/` (`*.spec.mjs`), sharing one pure fixture builder under `tests/helpers/`.
2. **Dynamic registry enumeration**: tests import `COMMANDS` and `GATES` directly and assert every registered command/gate name is covered by at least one explicit scenario generator table (so adding a command or gate without classifying its chaos vector fails immediately).
3. **Canary byte-hash verification**: reuse or extend hash-snapshot verification on both outside-case target files and ambient `DSH_HOME`/`BSIM_WORKSPACE` sentinel files across every hostile command invocation.

## Alternatives

- Hardcoding command and gate names inside test arrays: rejected because a newly added command or gate would silently escape the matrix.

## Risks / Trade-offs

- **E2E runtime overhead**: spawning the CLI for every command x corpus combination must stay fast (sub-second per group, using minimal fixture cases and sharing setup per test) so `pnpm test` stays fast and clean under pre-push.
- **Finding a real runtime bug mid-matrix**: enforced protocol — file a standalone `BUG-*` card, `prove-red`, land an independent fix commit/change first, then resume Change 3/3 cleanly.

## Migration Plan

- Land Change 3/3 via the standard 3-beat OpenSpec flow (`open` -> `apply` -> `archive --skip-specs --close`). Zero runtime migration needed.
