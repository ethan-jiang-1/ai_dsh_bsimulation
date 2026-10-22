# probes — debugging only

Probes are not gates. Use them to inspect a live composition or session:

- `e2e/` — `session.mjs` starts the dev GUI and Chrome, drives one turn through
  the composer, waits for a completed answer, and screenshots the result;
- `cdp/` — `page-probe.mjs` renders the real Web page through Chrome DevTools
  (title, visible text, affordances, console errors, screenshot);
- `session/` — `preset-mount-probe.mjs` (session/create), `follow-probe.mjs` (headless `session/follow` driver), `lead-turn-probe.mjs` (RPC prompt), `session-trace-probe.mjs` (raw zstd session log), shared `session-log.mjs`.

A probe result is an observation, not a success claim.
