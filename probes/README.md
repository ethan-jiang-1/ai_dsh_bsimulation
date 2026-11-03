# probes — debugging only

Probes are not gates. Use them to inspect a live composition or session:

- [e2e/](e2e/README.md) — ten scripts under two families. **Page:**
  `session.mjs` starts the dev GUI and Chrome, drives one turn through the
  composer, waits for a completed answer, and screenshots it; `page-replay.mjs`
  opens an existing session and its Decision view with no prompt/model;
  `dsh-page.mjs` mounts the pack in a real npm `dsh` and replays the Decision
  tab; `decision-signedin.mjs` does the signed-in variant; `dom-replay.mjs`
  renders the client documents in headless Chrome (this one runs in CI);
  `cockpit-shot.mjs`, `acceptance-setup.mjs`, `report.mjs`, `preflight.mjs` are
  helpers. Read the directory README before picking one: they disagree about
  what they prove;
- [cdp/](cdp/README.md) — `page-probe.mjs` renders the real Web page through Chrome DevTools
  (title, visible text, affordances, console errors, screenshot);
- [session/](session/README.md) — `preset-mount-probe.mjs` (session/create), `follow-probe.mjs` (headless `session/follow` driver), `lead-turn-probe.mjs` (RPC prompt), `session-trace-probe.mjs` (raw zstd session log), shared `session-log.mjs`.

A probe result is an observation, not a success claim.
