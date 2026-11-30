# snapshots — evidence, not prose

Tree rules for the recorded-session half live in [AGENTS](AGENTS.md): one
scenario per directory, a closed `snapshot.yml`, a fixture that is a
normalization fixed point, a request sidecar owned by the header-class pin, and
a final-workspace expectation that record and refresh never rewrite.

Three buckets, one umbrella. DSH keeps non-session expected output beside its
owning package; this repository folds it here on purpose, and each README names
its tier:

- `session/` — recorded-session scenarios for DSH's snapshot kit: replay input,
  request sidecars, and the keyless trace reader's contract
  ([session/README](session/README.md));
- `surface/` — the assembled model-visible surface JSON, DSH's owner-local
  expected-output tier ([surface/README](surface/README.md));
- `visual/` — page-contract freezes only, with an entry bar
  ([visual/README](visual/README.md)).

A snapshot is frozen evidence. Refreshing one is a behavior decision, not a
routine test update.

## Surface

`snapshots/surface/assembled.json` is the assembled model-visible surface
(presets, skill descriptions, client inject, clean-install composition). It is
the cheap early-warning pin — recorded from `--dump-config`, no boot — while the
`session/` sidecars are the authoritative "what reached the model" pin. Record it
with `node checks/release/profile-smoke.mjs --record-surface`; the
`pack-install` gate checks it. See [surface/README](surface/README.md).
