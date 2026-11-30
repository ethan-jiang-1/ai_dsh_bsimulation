# Session snapshots

`lead-l1.v1.jsonl` is a **redacted, minimal** session-log fixture. It is not a
recorded user session and contains no credentials or business data. It exists so
the keyless suite can assert the trace reader's contract:

- `agentPreset: "lead"`;
- BizSim Lead persona in `system/message`;
- Lead tool face in `request/header` (`ask_user_question`, `present`,
  `spawn_teammate`);
- `assistant/message` and `turn/end`.

The real session log remains the raw trace; this fixture only tests the reader.
Refresh it only when the reader contract changes, not to make a test pass.

## Recorded turn

[`lead-short/`](lead-short/README.md) holds the recorded-turn baseline
(`session.v4.jsonl`): one real Lead turn, projected for keyless replay. Its
title page carries the provenance, the replay recipe, and the refresh rules;
`tests/evidence/recorded-turn.spec.mjs` pins the projection contract.

`lead-short/snapshot.yml` declares the scenario for DSH's closed manifest parser
(profile `web`, `recording: live`, header class `lead` as the pin owner).
`lead-short/system-prompt.expected.md`, `lead-short/tool-schemas.expected.json`, and
`lead-short/skill-catalog.expected.md` are that class's request sidecars: the assembled prompt's stable half, every tool
schema, and the `<available_skills>` catalog message (skills travel as a user
message, not in the system prompt), compared verbatim by the replay. The prompt's tail is DSH's
runtime context (checkout path, GUI URL), which is environment-bound and stays
out of the pin.

Refresh the sidecars from today's assembly — never hand-edit them:

```sh
BSIM_SNAPSHOT_REFRESH=1 node --import ./checks/test/preload.mjs --test tests/evidence/recorded-turn-replay.e2e.mjs
```

The mode writes all three sidecars and prints their paths; review the diff
before committing. It is never set in CI, and it does not re-record the model stream.
