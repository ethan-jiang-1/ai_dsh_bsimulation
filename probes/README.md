# probes — debugging only

> 面：show（`dom-replay` 是 CI judge 例外；`acceptance-setup`/`preflight`/`report`/`session-log` 是非面）。与目录名冲突时，以合同例外表为准。规则 = [surface-contract](../docs/surface-contract.md)。

Probes are not gates, with the one CI exception named above. Use them to inspect a live composition or session:

- [e2e/](e2e/README.md) — nine scripts: six drive or replay a page, three are
  helpers. **Drivers:** `session.mjs` starts the dev GUI and Chrome, drives one
  turn through the composer, waits for a completed answer, and screenshots it;
  `page-replay.mjs` opens an existing session and its Decision view with no
  prompt/model; `dsh-page.mjs` mounts the pack in a real npm `dsh` and replays
  the Decision tab; `decision-signedin.mjs` does the signed-in variant;
  `dom-replay.mjs` renders the client documents in headless Chrome (this one runs
  in CI); `cockpit-shot.mjs` captures one surface. **Helpers:**
  `acceptance-setup.mjs`, `preflight.mjs`, `report.mjs`. Read the directory
  README before picking one: they disagree about what they prove;

Two evidence rules apply to every probe. A run leaves **one** screenshot per
output path — the success shot or the failure shot, never both, so a stale
`*.failed.png` cannot sit beside a green run. And a claim that needs a real host
passes the npm binary explicitly: `DSH_BIN="$(type -P dsh)"`, because after
`source dev/env.sh` the bare name `dsh` is a shell function, not a path;
- [cdp/](cdp/README.md) — `page-probe.mjs` renders the real Web page through Chrome DevTools
  (title, visible text, affordances, console errors, screenshot);
- [session/](session/README.md) — `preset-mount-probe.mjs` (session/create), `follow-probe.mjs` (headless `session/follow` driver), `lead-turn-probe.mjs` (RPC prompt), `session-trace-probe.mjs` (raw zstd session log), shared `session-log.mjs`.

A probe result is an observation, not a success claim.
