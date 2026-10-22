# End-to-end page probe

One command drives a real turn through the real Web page and records what a
human would see. This is a **dev probe, not a gate**: it needs a built Web
client, Chrome, and a model provider, so it never runs in `pnpm test`.

```sh
node probes/e2e/session.mjs --out runtime/e2e/turn.png
```

It starts the dev GUI itself (with the documented `dev-fullaccess` and
`dev-openrouter` overlays), scrapes the printed token URL, starts headless
Chrome against a fresh CDP port, types into the composer, sends, and waits for a
**completed** turn (the page adds a `Usage … tok` line and the expected answer;
the prompt echo alone does not count).

Flags: `--port`, `--cdp-port`, `--prompt`, `--expect`, `--timeout-ms`, `--out`,
`--chrome`, `--profile`, `--dsh-home`.

Prerequisites, and why each one bites:

- a built `vendor/dsh/apps/web/dist` — a fresh client build is still blocked
  (`dev/README.md`); the probe reports `composer did not mount` when it is absent;
- Chrome at the default macOS path, or `--chrome <path>`;
- a model the profile can resolve. The openrouter overlay is a fallback: with
  `OPENROUTER_API_KEY` unset the probe warns and the turn relies on the primary
  provider (a green run was observed in exactly that state); without any
  provider the turn fails in the page with
  `no adapter registered for provider "openrouter"`;
- the page remembers its last workspace. If that directory was moved, the first
  turn fails with `working-directory: directory does not exist`; the probe
  creates the path and retries once.

The report also **joins the page to the trace**: it finds the newest session
directory in the dev home, reads it with the product reader, and fails when the
session's `cwd` does not match the workspace chip on the page. It prints the
session id, event count, turns, and tool errors.

What it proves: the page mounts, the composer accepts input, the send path works,
a model turn completes, the answer is on screen, and the page turn belongs to a
real session log. What it does not prove: answer quality, a fresh-clone build, or
a human review.

Artifacts always land next to `--out`: the JSON report as `report.json`, the
success screenshot at `--out`, and — when the page connection survived — a
failure screenshot as `<out>.failed.png`. A run that ends in a page-level
failure is still evidence: the report carries the failure text and a screenshot.
