# Tasks

## 1. Evidence fields

- [x] 1.1 Add a failing test that a child session with `parentSession` is named by `bsim trace` and the trace gate; run `node --test tests/lib/evidence/trace.test.mjs` and see it fail before the implementation.
- [x] 1.2 Extend `summarizeSessionLog` with `parentSession`, `origin`, `delegationDepth`, and the subagent label; verify the existing trace tests still pass.
- [x] 1.3 Extend `findWorkspaceSessions`/`childSessionsForRun` and `traceFacts`/`traceRun`/`freezeTraceSummary` with child evidence; verify `bsim trace --json` names the child and its preset/depth.

## 2. Gate and docs

- [x] 2.1 Add the role-clone warning and unavailable-child note to `checkTrace`; verify the role-clone test passes and the existing Lead checks stay green.
- [x] 2.2 Update `docs/design/70-feedback-and-traces.md` and `docs/design/15-run-protocol-map.md`; verify the doc-contract tests pass.

## Workflow follow-up

- Add the `docs/spec-trace.md` rows after the delta is archived; verify `tests/contracts/spec-trace.test.mjs` passes with the archived requirements.

## Delivery Record

- 外部行为: `bsim trace`/`TRACE.md` and the trace gate name child sessions with preset, depth, and label; a Lead-preset child is a role-clone warning; an unreadable child is unavailable.
- 影响面: trace projection, trace gate, session summary; no state or bundle format change.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/trace.test.mjs` (21 pass); `node --test tests/contracts/module-surface.test.mjs tests/contracts/spec-trace.test.mjs` (11 pass); `pnpm verify:fast` PASS (complexity allowlist entry removed).
- 未执行的检查: full `pnpm test`/`pnpm verify` (run at closeout); `docs/spec-trace.md` proof-row check runs after the delta is archived.

## Deviation Register

- deviation: `docs/spec-trace.md` rows land after archive because `tests/contracts/spec-trace.test.mjs` reads current specs; basis: that test; landing: same closeout after the delta merge.
