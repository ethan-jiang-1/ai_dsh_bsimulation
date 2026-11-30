# snapshots — evidence, not prose

Tree rules for the recorded-session half live in [AGENTS](AGENTS.md): one
scenario per directory, a closed `snapshot.yml`, a request sidecar owned by the
header-class pin, and a final-workspace expectation that record and refresh never
rewrite.

Three buckets:

- `session/` — redacted session-log fixtures for the keyless trace reader ([session/README](session/README.md));
- `visual/` — browser screenshots and computed page state ([visual/README](visual/README.md));
- `surface/` — the assembled model-visible surface JSON ([surface/README](surface/README.md)).

A snapshot is frozen evidence. Refreshing one is a behavior decision, not a
routine test update.

## Surface

`snapshots/surface/assembled.json` is the assembled model-visible surface
(presets, skill descriptions, client inject, clean-install composition). Record
it with `node checks/release/profile-smoke.mjs --record-surface`; the
`pack-install` gate checks it. See [surface/README](surface/README.md).
