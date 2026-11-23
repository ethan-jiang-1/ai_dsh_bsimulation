# Design

## Context

`manualDrift` previously wrapped `caseFiles(runDir).read` in a helper that turned every exception other than `GrammarError` into `null` (which the caller interpreted as `missing` or pre-reference run). `read.mjs#readTextResult` already separates `absent` (`ENOENT`/`ENOTDIR`) from `escaped` and `unreadable` (`EACCES`, `EISDIR`, etc.).

## Goals / Non-Goals

- Goals: reuse `readTextResult` uniformly for root manuals, `reference/PHASES.md`, and `reference/*` files; remove the duplicated comparison loop via a local helper.
- Non-Goals: no change to `MANUAL_FILES`, `referenceFiles()`, or `describeManualDrift` message formatting.

## Decisions

- Use `readTextResult(runDir, rel)`: `status === 'absent'` maps to `missing`; any other `!ok` maps to `unreadable`.
- Check `readTextResult(runDir, 'reference/PHASES.md').status !== 'absent'` before iterating `referenceFiles()` so an unreadable `reference/PHASES.md` is audited rather than treated as a pre-reference run.

## Alternatives

- `none: readTextResult is already the shared ReadResult classification primitive in read.mjs`.

## Risks / Trade-offs

- Low risk: `isMissingFsError` keeps `ENOENT` and `ENOTDIR` mapped to `absent` while routing `EACCES`/`EISDIR`/`GrammarError` to `!ok`.

## Migration Plan

- None required.
