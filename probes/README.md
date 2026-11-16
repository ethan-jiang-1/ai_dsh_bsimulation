# probes — observation and analysis (show)

> 面：show。产物是证据：截图、摘要、报表、导出；红了只叫人来看，不拦变更。`dom-replay` 是唯一的 CI judge 例外；`acceptance-setup`/`preflight`/`report`/`session-log` 是非面。与目录名冲突时，以合同例外表为准。规则 = [surface-contract](../docs/surface-contract.md)。

Probes are not gates, with the one CI exception named above. They observe two
data sources: a live composition or session, and the repository's own artifacts.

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
`source tools/dev/env.sh` the bare name `dsh` is a shell function, not a path;
- [cdp/](cdp/README.md) — `page-probe.mjs` renders the real Web page through Chrome DevTools
  (title, visible text, affordances, console errors, screenshot);
- [session/](session/README.md) — `preset-mount-probe.mjs` (session/create), `follow-probe.mjs` (headless `session/follow` driver), `lead-turn-probe.mjs` (RPC prompt), `session-trace-probe.mjs` (raw zstd session log), shared `session-log.mjs`.
- [analyze/](analyze/README.md) — three read-only reports over repository
  artifacts, not a live session: the run-bundle audit (`runs.mjs`), the backlog
  intake (`backlog.mjs`), and the archived-change audit (`archive.mjs`). They back
  `pnpm backlog:status` and `pnpm openspec:audit` and print; `runs`/`archive` exit
  1 only under `--strict`, and `backlog` never exits 1.

A probe result is an observation, not a success claim.
