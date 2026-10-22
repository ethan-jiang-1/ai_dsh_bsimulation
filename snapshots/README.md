# snapshots — evidence, not prose

Buckets in use: `session/` and `visual/`. Planned: `replay/` and `fixtures/`.

- `replay/` — recorded sessions for model-visible assembly checks (planned);
- `visual/` — browser screenshots / computed state for the cockpit;
- `fixtures/` — small corpora used by tests (planned);
- `session/` — redacted session-log fixtures for the keyless trace reader.

A snapshot is frozen evidence. Refreshing one is a behavior decision, not a
routine test update.
