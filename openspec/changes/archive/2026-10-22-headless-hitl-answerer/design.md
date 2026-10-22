# Design

## Context

DSH's `user-questions` service exposes a scoped `user-questions/request`
waterfall. An answerer returns `{ answers: [{ id, selected, custom? }] }` or
calls `next()`. The Web UI is one answerer; headless runs have none.

The BizSim run bundle has a cwd and a `human/` area. The answerer can read that
cwd from `request.agent.session.cwd` (the service only admits a live root agent
for agent-scoped requests).

## Goals / Non-Goals

- Goal: answer a headless `ask_user_question` from a prepared run-scoped file.
- Goal: fail closed on anything incomplete or ambiguous.
- Goal: keep the DSH session log as the trace; no second state.
- Non-goal: replace the Web answerer or automate H1/H2 approval.
- Non-goal: let the Lead answer its own question.

## Decisions

1. **File location and schema.** `human/ANSWERS.json`:
   ```json
   {
     "schema": 1,
     "operatorSupplied": true,
     "answers": {
       "h0-frame": { "selected": ["Confirm"], "custom": "" }
     }
   }
   ```
   `operatorSupplied` must be exactly `true`; the file is a human-prepared input.
2. **One complete batch.** Every requested question id must be present; missing
   ids, unknown option labels, or an empty answer delegate to `next()`.
3. **No writes.** The answerer reads files only. The Lead records the decision
   as operator-supplied in `decisions/DECISIONS.md`/feedback; the session log is
   the raw trace.
4. **Mount a pack host row.** `bizsim-hitl-answerer` names the pack package; the
   plugin registers a root `ctx.on('user-questions/request', ...)`. Untagged
   listeners are admitted for agent-scoped requests; the handler checks
   `request.agent?.session?.cwd` and the run file.
5. **No answerer = no answer.** If the file is absent or invalid, call `next()`;
   the question remains pending/fails like today. No fallback to a model guess.

## Alternatives

- **UI-only:** rejected; headless remains blocked.
- **CLI `bsim answer` calling the answer RPC:** rejected for the first slice;
  it needs race/pending detection and an authenticated Web client.
- **Lead self-answer:** rejected; collapses the human authority boundary.
- **Write the answer into `state.json`:** rejected; a second state authority.

## Risks / Trade-offs

- The answer file is a human-prepared input and can be stale; require all ids and
  validate option labels, and record the provenance in decisions.
- A root listener could answer a non-BizSim run if it happens to have the file;
  the cwd/file check is the scope.
- No integration test of the full Web/session lifecycle in the first slice; the
  helper is unit-tested and the row is config-checked.

## Migration Plan

No migration. Add the row to the pack bundle; existing runs without
`human/ANSWERS.json` behave as before.
