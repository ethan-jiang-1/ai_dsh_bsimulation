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
- the dev profile must resolve a model. Without the openrouter overlay the turn
  fails in the page with `no adapter registered for provider "openrouter"`; the
  probe always passes the overlay;
- the page remembers its last workspace. If that directory was moved, the first
  turn fails with `working-directory: directory does not exist`; the probe
  creates the path and retries once.

What it proves: the page mounts, the composer accepts input, the send path works,
a model turn completes, and the answer is on screen. What it does not prove:
answer quality, a fresh-clone build, or a human review. A run that ends in a
page-level failure is still evidence: the report carries the failure text and a
screenshot.
