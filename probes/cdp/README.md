# CDP page probe

Render the real Web page in headless Chrome and report what a human would see.
This is a **dev probe, not a gate**: it needs a live dev server, a browser, and a
built Web client, so it can never be a keyless repository check.

## Prerequisites

1. A dev GUI on a non-3080 port:

   ```sh
   source tools/dev/env.sh
   pnpm -s dsh --profile bizsim --port 3110 --no-open
   # prints http://127.0.0.1:3110/?token=…
   ```

2. A built Web client in `vendor/dsh/apps/web/dist` (`tools/dev/vendor-build.sh`).
   A fresh client build is a known blocker in this environment; see
   `tools/dev/README.md`. Do not copy bundles from the global install.

3. Chrome with a DevTools endpoint:

   ```sh
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
     --headless=new --no-sandbox --disable-gpu --disable-crash-reporter \
     --user-data-dir=/tmp/bsim-chrome --remote-debugging-port=9222 about:blank
   ```

   `--no-sandbox` is required when Chrome runs inside another sandbox; without it
   the browser dies with `sandbox initialization failed`.

## Run

`page-probe.mjs` is the only entry here; it prints the title, visible text,
affordances, console errors and a screenshot.

```sh
node probes/cdp/page-probe.mjs \
  --url 'http://127.0.0.1:3110/?token=…' \
  --out snapshots/visual/dev-gui.png \
  --expect 'BizSim Lead'
```

The probe navigates, waits for the SPA to settle, reads the title, visible text,
editable fields, buttons, and console errors, writes a screenshot, and exits
non-zero when the page is empty or the expected text is missing.

## What it proves

- the real page loads and the SPA mounts (`document.readyState === complete`);
- the visible affordances are present (workspace chip, preset chip, composer);
- the named text is on screen (`--expect`);
- no uncaught exception or console error was recorded in the window;
- a screenshot exists at `--out`.

## What it does not prove

- that a model turn runs, or that its answer is good;
- that the run bundle is valid (`bsim check` owns that);
- that the Web client builds from a fresh clone (see prerequisites);
- that a human reviewed anything.

Observed 2026-10-22 on the `bizsim` dev profile at port 3110 (a retired dev
port; the current default is 3132): title `DSH Local Build`, workspace
`sample-5`, preset `BizSim Lead`, composer visible, zero console errors,
screenshot `snapshots/visual/dev-gui-3110.png`.
