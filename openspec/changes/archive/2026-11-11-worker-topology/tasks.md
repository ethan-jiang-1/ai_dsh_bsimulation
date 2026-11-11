# Tasks

## 1. Preset and bundle

- [x] 1.1 Add a failing preset test for the four fixed role tools and the absent team rows; run `node --test tests/contracts/presets.test.mjs`.
- [x] 1.2 Replace the Lead preset's single subagent row with the four fixed rows and the two control rows; remove the team rows from the bundle; verify the preset test passes.
- [x] 1.3 Rewrite `simulate`/`OPERATIONS`/`OWNERS` and the Lead persona from team/tasks to fixed role workers; verify the scaffold docs and skill descriptions.

## 2. Trace face and role evidence

- [x] 2.1 Update the trace gate Lead face to the four role tools and make a Lead-preset child a full-run error; add role-set tests and verify `node --test tests/lib/evidence/trace.test.mjs`.
- [x] 2.2 Update the trace/session-log tests' Lead fixtures and the `teamMembers` wording; verify `node --test tests/lib/evidence/session-log.test.mjs tests/lib/evidence/trace-run.test.mjs`.

## 3. Distribution smoke

- [x] 3.1 Update `checks/release/profile-smoke.mjs` and the distribution test to assert the preset rows plus `bizsim-hitl-answerer` and no team rows; verify the keyless smoke or its unit test.
- [x] 3.2 Update `docs/design/20-roles.md`, `docs/design/10-architecture.md`, `docs/design/70-feedback-and-traces.md`, and `docs/00-index.md`; verify the doc-contract tests.

## Delivery Record

- 外部行为: full runs use four fixed role subagent tools; the trace gate requires the role face and role-set children; the bundle no longer inserts team rows.
- 影响面: Lead preset, bundle, run skills/scaffold, trace gate, distribution smoke, docs; no state format change.
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/contracts/presets.test.mjs` (8 pass); `node --test tests/lib/evidence/trace.test.mjs` (21 pass); `node --test tests/cli/surface.test.mjs` (28 pass); `node --test tests/contracts/session-trace.test.mjs` (1 pass); `pnpm verify:fast` PASS. The composition probe is the controlled observation recorded in the research card (Lead header + panelist child header).
- 未执行的检查: full `pnpm verify` incl. pack-install (run at the distribution change); `docs/spec-trace.md` rows for the new requirements after archive.

## Deviation Register

- deviation: the profile-smoke requirement delta and the one-of-two/package/docs cleanup land in `distribution-drop-agent-team`, not this change; basis: the card splits the distribution boundary; landing: the next change in the card map.
- deviation: `docs/spec-trace.md` rows for the new requirements land after archive; basis: `tests/contracts/spec-trace.test.mjs` reads current specs; landing: same closeout.
