# Proposal: case-io-regular-file-guard

## Why

`BUG-809` (P0): `readTextResult` and `caseFiles(runDir).read` in `packages/bizsim-pack/src/lib/read.ts` (as well as `readKernelText`/`readKernelBytes` in `case-ops.ts` and `readLockToken` in `state.ts`) opened files with `fs.readFileSync` without verifying `stat.isFile()` beforehand. Replacing `state.json` with a FIFO without a writer blocked the single-threaded host event loop indefinitely on `open(2)`, freezing `/bizsim/projection`, `/bizsim/cases`, `/bizsim/workspace`, and `bsim status`.

Contract: `run/lifecycle::Case operations use contained I/O channels and reject invalid paths`.

## 可观察断言

- 入口: `GET /bizsim/projection?run=<case>` and `readTextResult`/`caseFiles.read` on a case with a FIFO `state.json`.
- 看到: The reader fails closed immediately with a coded non-regular-file error (`400 state-unreadable` on `/bizsim/projection`), never opening the FIFO, and the host keeps serving `/bizsim/cases` and other routes.
- 反例: Reverting the `stat.isFile()` check in `read.ts` causes `tests/lib/cockpit/routes-adversarial.spec.ts :: a FIFO state.json is refused as a non-regular file and the host keeps serving other routes` to time out and fail red.

## What Changes

- Check `fs.statSync(resolved).isFile()` before `fs.readFileSync` in `readTextResult` and `caseFiles.read` (`src/lib/read.ts`), `readKernelText`/`readKernelBytes` (`src/lib/case-ops.ts`), and `readLockToken` (`src/lib/state.ts`).
- 明确不做：Does not alter regular-file performance, directory `EISDIR` behavior, or symlink escape rejection.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/case-ops.ts`, `packages/bizsim-pack/src/lib/state.ts`
- Compatibility: Backwards-compatible; regular files and contained symlinks to regular files read identically.
- Acceptance: `tests/lib/cockpit/routes-adversarial.spec.ts`

## Decomposition

- source_issue: `BUG-809-fifo-state-hangs-host`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One contract (`regular-file pre-open guard`) owned by `src/lib/read.ts` + `case-ops.ts` + `state.ts`.
- not_split_because: Single I/O precondition across the contained case readers.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/read.ts`
- seam: state
- bounded question: How do synchronous case readers reject FIFOs, sockets, and devices before `open(2)` blocks the host event loop?
- adjacent contracts: `cockpit/projection`, `run/gates`
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.ts`
- not in scope: Shell write-fence (`host-write-fence-completeness`)
- triggered policies: `openspec/rejected/run.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.ts`
- discovery entry: `openspec/specs/run/lifecycle/spec.md`
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.ts`
