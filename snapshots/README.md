# snapshots — evidence, not prose

Two buckets:

- `session/` — redacted session-log fixtures for the keyless trace reader;
- `visual/` — browser screenshots and computed page state.

A snapshot is frozen evidence. Refreshing one is a behavior decision, not a
routine test update.

## Surface

`snapshots/surface/assembled.json` is the assembled model-visible surface
(presets, skill descriptions, client inject, clean-install composition). Record
it with `node checks/release/profile-smoke.mjs --record-surface`; the
`pack-install` gate checks it. See [surface/README](surface/README.md).
