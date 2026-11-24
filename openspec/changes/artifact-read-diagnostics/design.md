# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-277` | `bsim digest`/`calc` before the basis/scenario artifacts exist | `ENOENT` with an absolute path | `tests/cli/commands.spec.mjs :: digest and calc name a missing artifact instead of leaking ENOENT` |
| `BUG-278` | a compass-read artifact is a directory | `EISDIR` escapes `bsim status` | `tests/cli/commands-errors.e2e.mjs :: status names an unreadable compass artifact instead of throwing EISDIR` |

## Context

`basisDigest` and `calc` read through `caseFiles.read` (raw), and `describeReadFailure` on `absent` surfaces the fs message. `pendingBlockRequest` read `human/FEEDBACK.md` raw; `deriveCompass` swallowed some reads but not all of status's.

## Goals / Non-Goals

- Goals: named, portable diagnostics; a non-zero exit; no errno text.
- Non-Goals: digest values, calc semantics, the status payload.

## Decisions

- `absent` gets its own sentence ("not reached the … phase"); other statuses use `describeReadFailure`.
- `pendingBlockRequest` classifies with `caseFiles.kind` and reports through an optional problems array, so the projection stays silent while `status` speaks.
- `status` also checks the two compass-read artifacts' kinds and exits 2 when any is not a regular file.

## Alternatives

- Catching errno in each command: rejected — that still prints the kernel message and loses the artifact name.
- Making `deriveCompass` throw: rejected — regeneration must stay possible for the writers.

## Risks / Trade-offs

- `bsim status` now exits 2 for an unreadable artifact that it previously ignored (when the read was swallowed); that is the diagnostic the card asks for.

## Migration Plan

- None: a healthy case is unchanged.
