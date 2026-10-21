# probes — debugging only

Probes are not gates. Use them to inspect a live composition or session:

- `cdp/` — browser/CDP probes for the Web surface;
- `session/` — `preset-mount-probe.mjs` (session/create), `follow-probe.mjs` (headless `session/follow` driver), `lead-turn-probe.mjs` (RPC prompt), `session-trace-probe.mjs` (raw zstd session log), shared `session-log.mjs`.

A probe result is an observation, not a success claim.
