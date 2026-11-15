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
