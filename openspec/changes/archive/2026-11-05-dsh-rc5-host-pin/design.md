# Design

## Context

The superproject stores one gitlink for `vendor/dsh` plus `vendor/MANIFEST.json`;
the tag/commit are one fact. Three consumers read that fact:

- `checks/gates/vendor.mjs` asserts the tag and the submodule HEAD;
- `openspec/specs/distribution/spec.md` declares the pinned host as the floor of
  `engines.dsh`, and `checks/gates/pack.mjs` requires the pinned host to appear
  in that literal range;
- `checks/release/*` and `_dist/安装手册.md` name the same baseline.

The host moved 19 commits (667 files) from rc.2 to rc.5, including client
packages. A fresh rc.5 checkout has no `lib/` or `apps/web/dist`; the dev GUI
cannot boot until `dev/vendor-build.sh --clean` rebuilds them.

## Goals / Non-Goals

Goals:

- one tested baseline: pin, `engines.dsh` floor, CI install, manual, and dev GUI
  are all rc.5;
- the spec, manifest, and 67 guide carry the same literal range;
- the dev GUI boots and renders on rc.5 before the pin is committed.

Non-goals:

- no pack version bump (the pack content is unchanged; rc.5 is a host pin);
- no run-protocol, preset, or cockpit behavior change;
- no support claim for rc.2–rc.4 after this change.

## Decisions

- **Pin = floor = rc.5.** The spec defines the floor as the pinned host; keeping
  rc.2 as the floor would require splitting that rule and asserting support for
  hosts this change does not regress. One fact, one version.
- **CI installs the same baseline.** `release-canary` moves from rc.2 to rc.5;
  the floor test and the dev pin must not disagree.
- **The clean vendor build is part of the pin change.** rc.5 has new client
  packages, so stale rc.2 `lib/` must be deleted and rebuilt; `--clean` is the
  documented path.
- **The lockfile's workspace-link change is accepted.** With rc.5 checked out,
  `linkWorkspacePackages` links the root devDependencies to the vendor packages
  instead of registry copies. That is the workspace contract; the diff is
  committed with the pin.

## Alternatives

- **Keep floor rc.2, move only the pin.** Requires changing the spec's
  pin-equals-floor rule and the pack gate, and keeps an untested rc.2–rc.4
  support claim. More contract change for less honesty.
- **Use the installed npm rc.5 binary instead of the submodule.** This is the
  P3 dev deviation and does not test the source tree the repo pins.
- **Stay on rc.2.** Keeps the drift to the global host and does not deliver the
  requested baseline.

## Risks / Trade-offs

- A stale rc.2 client `lib/` can mask a missing rc.5 build; `--clean` is mandatory.
- The Web shell must be rebuilt; a failure would leave the dev GUI unverified and
  stop the pin from landing.
- Dropping rc.2–rc.4 hosts is intentional; the pack is pre-release and the user
  owns both the profile and the host.
- The lockfile diff is large but mechanical (registry -> workspace link).

## Migration Plan

1. Check out `dsh-v0.2.1-rc.5`; update `MANIFEST.json`, `vendor/README.md`, and
   the vendor gate.
2. `pnpm install` (root), `pnpm --dir vendor/dsh install`, then
   `bash dev/vendor-build.sh --clean`.
3. Boot the dev GUI on rc.5 and run the page probe; only then land the pin.
4. Regenerate `_dist/安装手册.md`; run `pnpm openspec:check`, `pnpm verify`,
   `pnpm test`.
5. Rollback: check out rc.2, run both installs and the clean build again. No run
   data is migrated by this change.
