# L1 headless follow evidence — BizSim Lead

- date: 2026-10-21
- kind: **controlled observation**, not a keyless regression gate
- profile: `bizsim` (dev home `runtime/harness-home`)
- session: `session-<redacted>`
- driver: `probes/session/follow-probe.mjs` (no browser UI)

## What was run

```sh
DSH_HOME="$PWD/runtime/harness-home" pnpm -s dsh --profile bizsim --port 3110 --no-open
DSH_HOME="$PWD/runtime/harness-home" \
  node --import tsx/esm probes/session/follow-probe.mjs --port 3110 --token <token>
```

The probe opens the DSH Gateway mux (`/api/remote.mux`) with
`RemoteStreamMuxClient`, follows the session, sends one prompt over
`session/prompt`, and waits for the durable `turn/end`.

## Observed

- follow frames: `snapshot`, then `event`
- event types: `turn/start`, `step/start`, `system/message`, `user/message`,
  `request/header`, `request/context`, `assistant/message`, `step/end`,
  `turn/end`
- assistant: `BIZSIM-L1-OK`
- `turnEnded: true`

## What this proves

A real model turn can be created, driven, and observed **without opening the
Web UI**, using the native `session/follow` channel. The run still uses the DSH
session log as the raw trace; the probe only reads the live stream.

## Limits

- Still a controlled observation with a real model and local credentials; not a
  keyless gate.
- The probe imports the vendored `RemoteStreamMuxClient` source through `tsx`;
  a future client package export would remove that path dependency.
- The dev home credentials and session log are local and gitignored.
