# End-to-end page probe

## Probe tiers & entry points

Not every script in `probes/e2e/` is a gate. Only `dom-replay.ts` blocks CI; every other file here is either a manual real-page gate or an on-demand diagnostic / exploration driver:

| Script | Tier | Command | Needs | Role |
|---|---|---|---|---|
| `dom-replay.ts` | **CI blocking gate** (`judge` exception) | `pnpm test:page` | Chrome only (no DSH, no model) | Single headless Chrome CDP session (`--remote-debugging-port=0`) verifying Decision DOM/copy, Settings composer React mount, 390px/1280px `--dsh-composer-side-clearance` dock alignment (`evaluateDockAlignment`), popover viewport bounds (`evaluatePopoverBounds`), and dark+coarse-pointer `anchoredPanels` stress checks (`evaluateErrorVisibility`, `evaluateInteractiveNesting`) |
| `dsh-page.ts` | **Manual real-page gate** | `pnpm test:page:dsh` | npm `dsh` + Chrome (no model) | Isolated profile + the pinned-host synthetic case (`session-p3a`) verifying cold `bizsim/projection`, `SessionHeaderChip`, `CaseProgressDock`, and `noPageErrors`/`noSseWarnings` tripwires |
| `page-replay.ts` | **On-demand exploration probe** | `tsx probes/e2e/page-replay.ts …` | Built Web client + Chrome (no model) | Replays an existing session's Decision/Cases view and captures `exceptions` + `sseWarnings` |
| `inspector-dump.ts` | **On-demand diagnostic probe** (`show`) | `pnpm probe:inspector` | Running dev GUI with `--inspector` (no model) | Fetches DSH 0.2.2 `DSHInspector.getSources` / `DSHInspector.getCordisTree` snapshot (plus optional `--with-network` CDP Network summary) over Inspector HTTP/CDP, redacts tokens, and prints Cordis fiber/slot/service JSON |
| `consistency.ts` | **On-demand exploration probe** | `pnpm probe:consistency -- --workspace <dir>` | Nothing (no browser, no host, no model) | Reads every case's `state.json` against the host's own projection reader and reports where they disagree (blocked run shown answerable, closed run asking, legacy brief with a confident ask) |
| `ui-sweep.ts` | **On-demand visual sweep probe** | `pnpm probe:ui-sweep -- [--live\|--matrix\|--compare <dirA> <dirB>]` | `vendor/dsh/apps/web` Playwright + Chrome (no model) | Read-only visual sweep & 6-in-1 oracle (`overflow`, crushed tags/icons, computed WCAG AA contrast, console/pageerror, `/bizsim/*` HTTP `>= 400`, `ariaSnapshot()`), writing gitignored PNGs + `gallery.html` + `report.json` under `runtime/reports/ui-sweep/` |
| `journey.ts` | **On-demand exploration probe** | `tsx probes/e2e/journey.ts …` | Running dev GUI + Chrome CDP | Walks named multi-case UI journeys for discovery radar |
| `fixture-freshness.ts` | Shared helper | imported by `journey.ts` | — | compares a fixture run's recorded `agent_pack` identity with the current pack and refuses stale fixtures before journeys run |
| `decision-signedin.ts` | **Controlled observation** | `pnpm test:page:decision` | Signed-in sandbox home + Chrome | Opens the real Decision view against a signed-in provider home |
| `cockpit-shot.ts` | **On-demand screenshot probe** | `tsx probes/e2e/cockpit-shot.ts …` | Built Web client + Chrome | Captures guide screenshots per cockpit view |
| `session.ts` | **On-demand live-turn probe** | `tsx probes/e2e/session.ts …` | Built Web client + Chrome + model | Sends one real model turn and joins UI text to the session log |
| `cdp-harness.ts`, `preflight.ts`, `report.ts` | Shared helpers | imported by probes | — | Reusable isolated-DSH + Chrome exploratory CDP driver (`openExploratorySession`, atomic `--remote-debugging-port=0`, `status >= 400` capture, 4-in-1 oracle), prerequisite checks, and dated JSON report writer |
| `dom-replay-geometry.ts` | Pure geometry evaluators | imported by `dom-replay.ts`, `cdp-harness.ts`, `tests/checks/e2e/` | — | Rectangle-in, verdict-out checks (dock alignment, popover bounds, error visibility, interactive nesting, composer/doc-actions geometry); no Chrome, DOM, or filesystem, so the policy tests prove red on injected fixtures without launching a browser |
| `runtime-hygiene.ts` | Shared helper | imported by `probes/e2e/` and `probes/eval/` | — | Cross-platform detached process-group spawn/reap (`spawnDetached`, `killProcessGroup` with POSIX `-pid` and Windows `taskkill /T /F`), atomic loopback port-0 allocator (`allocateFreePort`/`allocateFreePorts`), and OS-aware Chrome resolver (`resolveChromeBin`) without WebSocket deps |
| `shared.ts` | Shared plumbing | imported by probes | — | CLI flag readers, JSON readers, child-process groups (delegating to `runtime-hygiene.ts`), token/CDP discovery, Cookie exchange, and the CDP WebSocket session every page driver reuses |
| `ws.d.ts` | Ambient types | `tsconfig.scripts.json` | — | Minimal `declare module 'ws'` surface for the CDP sockets (the workspace has `ws` but no `@types/ws`) |

> For zero-browser 66-plugin DSH Web + BizSim client assembly (slot wiring, locale switching, Cases navigation, `RemoteMock.assertNoUnmatched()`, and HMR `dispose()`), run `pnpm test:client:whole` (`tests/contracts/dsh-whole-client-*.vitest.ts`) instead of launching Chrome.

Manual probes default to one disposable world: the **E2E sandbox** under
`runtime/workspaces/e2e-sandbox/` (its own DSH home, workspace, fixture source,
state and log). Start the manual GUI with `pnpm dev:gui --e2e`; the normal
dev home and default workspace are never written by an E2E run. Pass
`--dsh-home runtime/harness-home` only when the observation needs an existing
dev session. The sandbox is not auto-deleted; remove it only on request with
`pnpm runtime:clean -- --e2e-sandbox --apply`.

---

One command drives a real turn through the real Web page and records what a
human would see. This is a **dev probe, not a gate**: it needs a built Web
client, Chrome, and a model provider, so it never runs in `pnpm test`. For a
no-model view regression, use `tests/contracts/cockpit-documents.spec.ts`
(document-layer replay).

```sh
tsx probes/e2e/session.ts --out runtime/e2e/turn.png
```

It starts its own DSH server on the E2E sandbox home/workspace (with the
documented `dev-fullaccess` and `dev-openrouter` overlays), scrapes the printed token URL, starts headless
Chrome against a fresh CDP port, types into the composer, sends, and waits for a
**completed** turn (the page adds a `Usage … tok` / `用量 … tok` line and the
expected answer; the prompt echo alone does not count).

Flags: `--port`, `--cdp-port`, `--prompt`, `--expect`, `--preset-id`,
`--workspace`, `--timeout-ms`, `--out`, `--chrome`, `--chrome-profile`,
`--profile`, `--dsh-home`, `--dsh-bin`, `--no-overlays`.

Use `--dsh-bin /path/to/dsh --no-overlays` to exercise an installed
npm DSH release instead of the vendored source launcher (`command -v dsh`
returns the `tools/dev/env.sh` shell function after `source`, not a path).
`--chrome-profile`
keeps browser state (and the remembered workspace) out of another run.
Without `--workspace` the probe uses the sandbox workspace. Pass
`--workspace /abs/project` when the claim is about a specific project; the session is created on that project and bound to the run. Before
typing, the probe reads the page's workspace chip. If it differs and the target
is already a registered DSH workspace, the probe opens `选择工作区`/`Choose
workspace` and clicks that menu row; if the target is not listed it refuses,
so a stale remembered workspace cannot send the turn into another case and leave
an orphan session there. Keep a profile that remembers the case or select it
first. Pass an explicit `--dsh-home` and omit `--workspace` only for a
page-path-only run; then the probe compares the workspace chip's basename only
after the turn.

Prerequisites, and why each one bites:

- a built `vendor/dsh/apps/web/dist` — a fresh client build is still blocked
  (`tools/dev/README.md`); the probe checks it (or an explicit `--dsh-bin`) before
  spawning and reports the missing prerequisite instead of waiting for
  `composer did not mount`;
- Chrome, resolved in this order: `--chrome <path>`, `CHROME_PATH`, `CHROME_BIN`,
  the platform default (macOS app bundle / `chrome.exe` on PATH / `google-chrome`
  on Linux). An explicit path is checked before spawn; pass `--chrome` when
  Chrome is not where the platform puts it;
- a model the profile can resolve. The openrouter overlay is a fallback: with
  `OPENROUTER_API_KEY` unset the probe warns and the turn relies on the primary
  provider (a green run was observed in exactly that state); without any
  provider the turn fails in the page with
  `no adapter registered for provider "openrouter"`;
- the page remembers its last workspace. If that directory was moved, the first
  turn fails with `working-directory: directory does not exist`; the probe
  creates the path and retries once. A resumed session updates its log file,
  not the session directory, so the probe uses the newer mtime.
- the page is Chinese by default. The probe dismisses the Developer Preview
  notice and accepts both `发送消息`/`Send message` and `用量`/`Usage` markers.

The report also **joins the page to the trace**: it finds the newest session
directory in its DSH home (the sandbox by default), reads it with the product reader, and fails when the
session's `cwd` does not match the workspace chip (or the exact `--workspace`),
when its `agentPreset` is not `--preset-id`, or when its last assistant text does
not contain the expected answer. It prints the session id, preset, cwd, event
count, turns, and tool errors. The report's `answer` comes from the session log,
not from `--expect`; `presetSeat` is only the page's new-task chip, while
`sessionPreset` from the log is the provenance authority.

What it proves: the page mounts, the composer accepts input, the send path works,
a model turn completes, the answer is on screen **and** in the session log, and
the page turn belongs to that workspace and preset. An empty workspace still
proves the page path, not a product run. What it does not prove: answer quality,
a fresh-clone build, or a human review.

Two helpers are shared, not drivers: `preflight.ts` holds the prerequisite and
workspace checks the page drivers call before they type, and `report.ts` writes
the JSON report and its dated copies.

Artifacts always land next to `--out`: the JSON report as `report.json`, a
dated copy under `<out-dir>/reports/<ISO>.json` for every run (a second probe in
the same directory cannot erase the first run's evidence), the success
screenshot at `--out`, and — when the page connection survived — a failure
screenshot as `<out>.failed.png`. A failure also keeps a dated copy under
`<out-dir>/failures/<ISO>.json`, so a later success does not erase the evidence.
A spawn failure (for example a bad `--chrome` path) is caught, the server is
stopped, and the report still lands. A run that ends in a page-level failure is
still evidence: the report carries the failure text and a screenshot.

## Browser journeys (no model)

`journey.ts` reuses a running sandbox GUI (started with `pnpm dev:gui --e2e`)
and a Chrome DevTools endpoint and walks
named journeys over real cases: boot/tabs, the cases home, closed/blocked/
reviewed/legacy/not-ready/malformed briefs, FINAL containment, process
narration, the run-set refusal, a no-case session, a settings write, the
quick-review process, a corrupt settings file, a malformed case card, a
symlinked brief, a symlinked workspace run set, and the Cases current marker.
Each journey records one screenshot and a JSON report; a `KNOWN` row names a
filed bug.

```sh
tsx probes/e2e/journey.ts --url "$GUI_URL" --cdp http://127.0.0.1:9333 \
  --workspace runtime/workspaces/e2e-sandbox/e2e --out runtime/e2e/journey
```

`--fixtures` builds the local fixture runs under `<workspace>/runs` from the
untracked `runtime/workspaces/e2e-sandbox/fixtures/` source set (create it locally; the error names
the expected directories). This is a controlled observation, not a keyless gate:
it sends no model turn and writes no run file.

## Model-free page replay

`page-replay.ts` opens an **existing** session in the page, switches to its
`Decision` view, and screenshots the rendered projection. It sends no prompt and
calls no model, so it can reproduce a UI/projection regression without provider
access:

```sh
tsx probes/e2e/page-replay.ts \
  --workspace runs/case-<v9> \
  --session "<sidebar session title>" \
  --expect "Conditional go" \
  --out runtime/e2e/replay/page.png
```

`--bind-run <run>` plus `--bind-recent` posts the [R-020](../../openspec/rejected/run.md#r-020) `POST /bizsim/session/enter`
binding for recent live sessions (fixture plumbing for a host-created session);
`--no-session-click` uses the session the page already created and made active
instead of clicking a sidebar row. Both are diagnostic aids, not a way to make a
legacy fixture carry a live agent.

`--replay <report.json>` re-runs the recorded `argv` of a prior page-replay
report; a page-level console exception now fails the probe instead of only being
stored in the report. `dsh-page --dsh-home <signed-in-home> --workspace <dir>
--signed-in` uses an existing provider home (no fixture session) for a
controlled observation. The binding route returns 200 and the Decision document
renders; what the signed-in variant adds is a real provider, not page evidence —
the keyless `dsh-page` run above already carries that claim.

`--session` is a substring of a sidebar session title already present in the
probe's DSH home (the sandbox by default; pass `--dsh-home runtime/harness-home`
to open an existing dev session). Use a v9+ case with an authored brief: the probe fails when the
Decision tab renders the legacy, error, not-ready, or no-workspace state. Those
states also contain `FINAL`, so `--expect FINAL` alone is not proof that the
brief rendered. The expectation is matched inside the rendered decision surface
(`.bsim-doc`, or the historical six-section dossier under
`[data-brief-mode="dossier"]`), and a successful report carries
`surface: "document"`. The probe opens the selected session (unless
`--no-session-click`), accepts the already-rendered BizSim brief in the current
right-sidebar layout, and falls back to clicking `决策`/`Decision` only when the
host exposes that tab. It waits for `--expect` and writes `report.json` plus the
PNG. `--new-session` creates an empty live session for the fixture binding; it
does not start a model turn. Use `session.ts` (or the page) when a new turn is
actually required. The document-layer replay
[`tests/contracts/cockpit-documents.spec.ts`](../../tests/contracts/cockpit-documents.spec.ts)
covers the Brief/Decision/Process trees in `pnpm test`.

## Real DOM replay (no DSH, no model)

`dom-replay.ts` renders the actual client `decisionDocument` with
React/ReactDOMServer, loads the result in headless Chrome, and asserts the DOM
(`.bsim-doc`, the case id, the recommendation, no `undefined`). It writes
`replay.html`, `report.json`, and a PNG.

```sh
pnpm test:page
# or: tsx probes/e2e/dom-replay.ts --out runtime/e2e/dom/replay.png
```

It needs Chrome only; it does not start DSH or call a model, and it uses the
tracked `tests/fixtures/brief/valid.json`. The P3a full-page spike is still
blocked by the host onboarding/session cache; the `dom-smoke` job proves the real browser
DOM/CSS of the document, not DSH slot hydration. CI runs it as `dom-smoke`.

## Signed-in Decision page (controlled observation)

```sh
pnpm test:page:decision
```

`decision-signedin.ts` uses the signed-in E2E sandbox home by default (credential
references are copied once from the operator's home) and the project workspace
`runtime/workspaces/e2e-sandbox/e2e`; it creates a fixture case,
opens the real page's BizSim tab, binds the live session to the run, and
requires the rendered `.bsim-doc` to carry the decision call. It needs provider
credentials, so it is a controlled observation, never a keyless gate. Pass
`--dsh-home runtime/harness-home` to target the dev home, or `--workspace` /
`--out` to point elsewhere. If the workspace is a
legacy run directory, the probe temporarily removes its `state.json` and
restores it in a `finally`; the temporary nested case is removed.

## Cockpit guide screenshot (no model)

`cockpit-shot.ts` opens the real Cases / BizSim surface on the E2E sandbox home
and screenshots the cockpit
(`--view cases|brief|process|settings|decision`); it is a controlled observation, not a gate.

## Real DSH page (P3a, no model)

`dsh-page.ts` creates an isolated `bsim setup` home/profile, a synthetic case,
and a sanitized session log/cache, then opens the **real DSH page** and asserts
the Decision document. It does not use a model or credentials.

```sh
pnpm test:page:dsh
```

`dsh-page.ts` resolves the installed npm `dsh` executable directly from `process.env.PATH` (skipping the checkout and ignoring any interactive shell function defined by `source tools/dev/env.sh`); pass `--dsh-bin /path/to/dsh` or set `DSH_BIN` to target a specific binary.

It needs the npm `dsh` executable and Chrome. The probe writes
`runtime/e2e/dsh-page/report.json`, `dsh-page-report.json`,
`runtime/reports/e2e/page-evidence.json` (the release-act record: schema
version, observed host version, pinned baseline, source commit and clean
pack-tree state, per-check booleans) and a
full-page `replay.png`; `--keep` retains the temp home/case. A run leaves exactly one
screenshot beside `out`: `replay.png` on success or `replay.failed.png` on
failure, never both, so a stale failure picture cannot sit next to a green run.
CI runs it on manual `workflow_dispatch` and on changes to the client/cockpit
surface; npm dsh and Chrome are not keyless dependencies of `pnpm test`.

**State (2026-12-16, fixture regenerated for `dsh` 0.3.0-rc.2; replayed against the pinned `0.3.0-rc.4` host on 2026-12-19).** `tests/fixtures/page/session.v4.jsonl.zstd` and `session-cache.json` are generated by a real keyless DSH `0.3.0-rc.2` replay (`agentPreset: lead`, valid v4 delivery markers passing `restoreReleasedV4Artifact`). The manual `pnpm test:page:dsh` observation was re-run against the pinned `0.3.0-rc.4` host on 2026-12-19, and all twelve checks pass. Clicking `?session=session-p3a` resolves cold `GET /bizsim/projection` directly to the fixture case (not `no-run`) while also testing **New session** binding via `POST /bizsim/session/enter` (200). After the photograph it opens the Start entry the way a user does — the left sidebar Cases panellist opens the workspace Cases view, while the right-pane guide opens the unified BizSim tab — and requires the tab chip plus a rendered case card (or the bilingual new-run entry hint). `replay.png` shows the rendered six-section brief in the right-sidebar BizSim tab. The probe installs via `dsh plugin add link:` and resolves the `dsh` binary against `engines.dsh`. This is a pinned-host observation, not a keyless `pnpm test` gate.

The session fixture is multi-frame: the header must be its own zstd frame, or
DSH treats the log as corrupt and drops the session. The probe also rewrites the
cache `workingDirectory` and the inbox prompt so the sidebar title and workspace
match.
