# Tasks

## 1. Adapter

- [x] 1.1 Add the supported-generation table and `unsupported` to `describeSessionLookup`; verify v3/v4 and a v5-only directory with an actionable message.
- [x] 1.2 Make `readSessionHeader` frame-wise and add a two-frame zstd fixture; verify the header is found without a full-text read.
- [x] 1.3 Keep `readSessionText` for summaries and add a corrupt-frame failure test.

## 2. Canonical paths

- [x] 2.1 Use `canonicalPath` in attach, trace facts, the trace gate, and the orphan scan; verify a symlinked case links and matches.
- [x] 2.2 Add a symlink regression test for `bsim session`/`bsim trace`.

## 3. Trace gate

- [x] 3.1 Remove the prompt-prose check from the gate and keep `agentPreset`/tool-face/assistant/turn checks; verify a run without the prose marker passes and a missing preset/tool fails.
- [x] 3.2 Keep the system text in `bsim trace` output and name it as a summary; verify `trace --json` still exposes it.

## 4. Docs and closeout

- [x] 4.1 Update the run-protocol delta, `70-feedback-and-traces.md`, and the data card; verify the supported-generation text.
- [x] 4.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: Session access declares v4/v3, fails loud on another generation, reads headers frame-by-frame, compares cwd canonically, and the trace gate no longer requires prompt prose.
- 影响面: session-log, trace, trace gate, publish error path, tests, design 70.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/lib/session-adapter.test.mjs` (3), `tests/lib/session-log.test.mjs`, `tests/lib/trace.test.mjs`.
- 未执行的检查: a real future-generation log (none exists); Windows symlink behavior.

## Deviation Register

- The persona prose remains a `bsim trace` output, not a gate input; an unknown generation is reported, never guessed.
