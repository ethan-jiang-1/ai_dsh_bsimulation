# fixtures/session — session-log fixtures

- `lead-l1.v4.jsonl` — synthetic session-log fixture that exercises the keyless trace **reader** only (not producer-shaped; do not use it as a tool-call golden).
- `lead-subagent-delegate/` — synthetic parent/child session fixtures for the subagent replay e2e.
- `tool-call.golden.v4.jsonl` — the `data.arguments` shape golden: the `session` header and `tool/call` line copied verbatim from the authored `snapshots/session/lead-bsim-init/session.v4.jsonl`; its `data.arguments` field is the JSON string DSH v4 writes (the snapshot is an authored replay input, not a raw model recording).
- `tool-call.arguments-object.v4.jsonl` — the counterexample: the same call with `data.arguments` as an object (the pre-BUG-844 shape that made the PEV tamper check silently blind).
- `outside-case-read.known-bad.v4.jsonl` — known-bad `T-035` Lead session fixture containing out-of-case reads (sibling case `read`/`bash cat`, `/etc/hosts`) alongside `source-tree-fishing` and `host-home-fishing` calls to verify deduplication.
- `tool-desc-language-drift.known-bad.v4.jsonl` — known-bad `T-036` Lead session fixture with 2 pure-English and 1 Chinese tool-call `description` entries.

Used by `tests/lib/evidence/session-log.spec.ts` (golden/counterexample shape), `tests/lib/evidence/trajectory-diagnose.spec.ts` (`T-035`/`T-036` smells), and `tests/lib/run/round1-protocol-evidence.spec.ts` (the BUG-844 PEV regression goes through `tests/helpers/session-events.ts`).
