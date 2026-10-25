# 63 — Dev environment isolation

> Read when: you are about to start any `dsh` process or probe.

The repo has **two DSH homes** and they are not interchangeable:

| Home | Path | Role |
|---|---|---|
| Dev home | `runtime/harness-home` | every agent/dev run, probe, smoke, and local Web GUI |
| Global daily home | `~/.dsh` | the user's daily DSH; **read-only** from this repo |

The global Web GUI is `http://127.0.0.1:3080`. It is out of bounds.

## Contract

1. **Force the dev home.** Source [`dev/env.sh`](../../dev/env.sh) before any
   `dsh`, probe, or Web run. It sets `DSH_HOME=$repo/runtime/harness-home` and
   intercepts bare `dsh` to the pinned `vendor/dsh` source.
2. **Never write `~/.dsh`.** No profile edits, plugin installs, credential
   writes, settings changes, or symlinks into the global home. Read-only
   inspection is allowed; bootstrap reads of a credential are a one-way copy
   into the dev home, never a write back.
3. **Do not touch 3080.** Do not start, stop, restart, rebind, or reconfigure the
   global GUI. Dev servers bind `127.0.0.1` on a non-3080 port and print their
   own token URL.
4. **Do not install globally.** No `pnpm add -g`, `npm install -g`, global
   `dsh plugin add`, or edits to the global `@deepseek-ai/dsh` installation.
   The plugin is loaded by the dev profile from `vendor/dsh` + the repo pack.
5. **Keep data local.** `runtime/` and `runs/` are gitignored. Dev session logs,
   credentials, profiles, and tarballs stay under the repo.
6. **A global change needs explicit authorization.** If a task truly requires
   touching `~/.dsh` or 3080, stop and ask the user; do not do it
   autonomously.

## What counts as interference

- a `dsh plugin` call without `DSH_HOME` pointing at the dev home;
- editing `~/.dsh/profiles/*` or `~/.dsh/.credentials.yaml`;
- copying a global `lib/client.js` into the vendor tree as a build shortcut
  (the build must use the vendored toolchain; see `dev/vendor-build.sh`);
- starting a dev server on 3080, or killing/restarting the process on 3080;
- committing `runtime/`, `runs/`, tokens, or credentials.

## Start the isolated dev GUI

```sh
cd "$(git rev-parse --show-toplevel)"
source dev/env.sh
pnpm -s dsh --profile bizsim \
  --patch dev/overlays/dev-fullaccess.yml \
  --patch dev/overlays/dev-openrouter.yml \
  --port 3132 --no-open   # pick a free non-3080 port if taken
```

`dev-fullaccess.yml` is a macOS Seatbelt workaround and `dev-openrouter.yml` is
a provider fallback; both are dev-only and never part of the pack.

## Audit

```sh
echo "$DSH_HOME"          # must be <repo>/runtime/harness-home
lsof -tiTCP:3080          # the global GUI must still be the same process
pnpm verify               # includes the dev-isolation gate
```

The `dev-isolation` gate in `checks/gates/dev-isolation.mjs` checks the forced
`DSH_HOME`, the documented contract, and that repo scripts do not reference
`~/.dsh` or port 3080.

## See also

- Dev tree and build: [dev/README](../../dev/README.md)
- Observation tools: [probes](../../probes/README.md)
- What stays out of git: [64-repo-hygiene.md](64-repo-hygiene.md)
- The isolation decision: [decisions](../decisions.md)
