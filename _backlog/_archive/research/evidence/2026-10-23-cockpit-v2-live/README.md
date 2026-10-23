# Cockpit v2 live E2E — 2026-10-23

Non-authoritative verification evidence for the archived C2 change
(`2026-10-23-cockpit-decision-surface`). It supplements that change's
`Deviation Register`, which recorded the live surface matrix as not run.

## Environment

- Dev Web GUI on `127.0.0.1:3135`, `DSH_HOME=runtime/harness-home`, built
  `vendor/dsh/apps/web/dist`, profile `bizsim`.
- Headless Chrome, CDP `127.0.0.1:9226`, 1280×900 and 390×844.
- v9 fixture: `runs/sample-4` (quick_review, `reviewed`, schema 9,
  `assessment/DECISION.json` rendered by `bsim brief --write`, FINAL present).
- Legacy fixture: `runs/sample-3` (schema 7, `reviewed`, has
  `RUN_RECORD.md`).
- The browser was driven with CDP: real page, real clicks, screenshots, console
  capture. The v9 case is a synthetic fixture, not a real BP product run.

## Results

| Check | Result | Evidence |
|---|---|---|
| 1280 sidebar `Brief` + Chat | pass | [`sidebar-1280.png`](sidebar-1280.png) |
| 1280 `Decision` view | pass | [`decision-1280.png`](decision-1280.png) |
| 390 `Decision` view (sidebar collapsed) | pass | [`decision-390.png`](decision-390.png) |
| 1280 dark (`prefers-color-scheme: dark`) | pass | [`decision-1280-dark.png`](decision-1280-dark.png) |
| v7 legacy run (`sample-3`) | pass: "This case predates the decision brief; FINAL is available", no readiness word | [`legacy-1280.png`](legacy-1280.png) |
| Truncated `DECISION.json` | pass: "The brief is not ready: Missing brief", no error page; recovered after restore | [`degraded-1280.png`](degraded-1280.png) |
| 2s visible poll | pass: changed `call.recommendation` to `conditional_go` and re-rendered; both surfaces updated within ~4s, consistent with the ≤2s poll | [`liveness-1280.png`](liveness-1280.png) |
| Console errors | pass: `[]` across the probe runs | logs quoted below |
| `Open full case` CTA | **fail**: after clicking it while Chat was selected, the main pane stayed Chat; `activate` adds the view to the active set but does not select it. Bug card: [cockpit open-full-case CTA](../../../../bugs/2026-10-23-cockpit-open-full-case-cta.md) | [`cta-failure-1280.png`](cta-failure-1280.png); log lines below |
| Keyboard-only | **not proven**: Tab reached the `Decision` tab, but Enter did not activate the view in the CDP probe; a full keyboard-only pass was not completed | probe log below |
| zh-CN live | **not run**: the shell reported `navigator.language: en-US`; `Emulation.setLocaleOverride` did not switch it and the dev profile has no locale setting. The client contract test now asserts the registered dictionaries (`决策简报` / `决策` vs `Decision brief` / `Decision`) | keyless test only |
| `runs/sample-1` legacy | **not readable**: it has no `RUN_RECORD.md`; `isRunDir` requires it, so the projection route 404s. `sample-3` is the working legacy fixture. The C2 issue's `sample-1` acceptance is inconsistent with the cockpit spec's `state.json` + `RUN_RECORD.md` requirement | — |

Probe log excerpts:

```text
chat clicked
chat view gone true
cta clicked
cta view false
...
keyboard reached {"t":"Decision","a":null,"r":"tab"}
keyboard activated view false
errors []
```

The CTA failure is a real affordance defect, not a screenshot ambiguity: the
click was dispatched on the sidebar button, the handler ran, and the selected
view stayed Chat. The root cause and fix criteria are in the bug card.

## Defects / gaps

**Fixed during verification.** The `Decision` view first rendered "No workspace"
because its `inject` read `ctx.sessions.binding(sessionId).session.cwd`, which
does not exist; the cwd is on the session-list summary
(`ctx.sessions.list.getSnapshot().byId[sessionId].cwd`). The fix is in
`src/client/client.js` and the contract test; no contract change, because the
archived C2 requirement already says the view reads the same store. Recorded as
[BUG-2](../../../bugs/2026-10-23-cockpit-decision-view-no-workspace.md).

1. **`Open full case` does not select the Decision view** — bug card
   [2026-10-23-cockpit-open-full-case-cta](../../../../bugs/2026-10-23-cockpit-open-full-case-cta.md).
   The C2 issue's own fallback applies if a public selection action is
   unavailable.
2. **Keyboard activation is not proven** — the tab is focusable, but Enter did
   not activate it in the probe. This may be a shell-owned tab behavior; do not
   claim a keyboard-only pass.
3. **Live zh-CN is not proven** — the dictionaries exist and are tested, but the
   running shell stayed `en-US`. A live zh screenshot needs a shell locale
   switch, which this dev profile does not expose.
4. **`sample-1` is not a readable legacy bundle** — use `sample-3`, or
   relax the bundle check only with a spec change. Do not claim the C2 issue's
   `sample-1` acceptance as executed.

## Environment note

The one model turn in the probe failed at the page level with
`no adapter registered for provider "openrouter"`. That is a provider setup
issue, not a cockpit fault; the failed turn still made the session non-blank, so
the `Decision` tab appeared. The cockpit read the run bundle independently of
the model provider.

## Reproduce

The probe scripts are host-local under `runtime/` (`c2-proof.mjs`,
`c2-390-cta.mjs`, `c2-states.mjs`, `c2-live-check.mjs`, `c2-zh.mjs`); they are
not committed. The sequence was:

1. `pnpm -s dsh --profile bizsim --port 3135 --no-open` with
   `DSH_HOME=runtime/harness-home`.
2. Create a session in `runs/sample-4` via `workspace/create` +
   `session/create` (agent preset `lead`).
3. Open the right sidebar, click `BizSim Cockpit`, then the `Decision` tab.
4. Change the brief, run `bsim brief <run> --write`, wait, and re-read.
5. Switch to `runs/sample-3` for legacy; truncate the brief for degraded.

## Do not claim

- Do not claim the CTA switches the view; it does not.
- Do not claim a keyboard-only pass; only Tab reachability was observed.
- Do not claim a live zh-CN screenshot; only the dictionary test.
- Do not claim `runs/sample-1` is a readable legacy bundle.
- The screenshots prove the rendered surfaces in this dev environment; they do
  not prove a real BP decision or a fresh-clone build.
