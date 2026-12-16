# Design

## Context

- Checked rejected: R-024 (`src/lib/read.ts` + `case-ops.ts` contained I/O), R-025 (typed failure status separation without raw errno crashes).

## Goals / Non-Goals

- Goal: Ensure every synchronous case artifact reader checks `fs.statSync(resolved).isFile()` before calling `fs.readFileSync`, returning coded unreadable errors on FIFOs/devices/sockets.
- Non-Goal: Change symlink containment semantics (`assertContainedPath`) or `absent` error classification.

## Decisions

1. `assertRegularFileStat(resolved, root, target)` in `src/lib/read.ts` runs immediately before `fs.readFileSync` in both `readTextResult` and `caseFiles(runDir).read`, failing with `{ code: 'EISDIR' | 'EINVAL', syscall: 'read' }` when `!stat.isFile()`.
2. `readKernelText`/`readKernelBytes` (`src/lib/case-ops.ts`) and `readLockToken` (`src/lib/state.ts`) perform the matching `stat.isFile()` check before `fs.readFileSync`.

## Alternatives

- Promote to openspec/rejected/: no (standard pre-open regular-file check within existing src/lib/read.ts architecture)

## Risks / Trade-offs

- Adds one synchronous `statSync` call per `readTextResult`/`caseFiles.read` invocation (negligible overhead vs blocking forever on a FIFO).

## Migration Plan

- none
