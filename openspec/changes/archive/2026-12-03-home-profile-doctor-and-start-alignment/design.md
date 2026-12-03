# Design: home-profile-doctor-and-start-alignment

## Context

In `vendor/dsh/apps/cli/src/profile-boot.ts`, DSH provides `profileContext` on the Cordis host context with authoritative `name` (booted profile) and `home` (`resolveDshHome()`). BizSim's host modules (`default-workspace.mjs`, `cockpit/routes.mjs`) previously ignored `profileContext`, preferred `BSIM_HOME` over `DSH_HOME`, called `readSetup(home)` without the active profile name, and validated startup workspaces in `bootstrapDefaultWorkspace` without sharing that validation in `GET /bizsim/workspace`. On the CLI side, `doctor` crashed uncaught on corrupt `setup.json` and climbed past read-only workspaces in `writableParent`, `list` called `readSetup(home)` outside its `try/catch`, `start` used `resolveTarget` instead of `assertWorkspace` while hardcoding `bizsim`/`3132`/`dsh` and leaving ambient `BSIM_WORKSPACE` in child `env`, and `tools/dev/env.sh` left `BSIM_HOME` set.

## Goals / Non-Goals

- **Goals:**
  - Introduce single-owner `resolveHostHomeAndProfile(ctx, options)` and `resolveConfiguredStartupWorkspace(ctx, options)` in `default-workspace.mjs`, consumed by both `bootstrapDefaultWorkspace` and `cockpit/routes.mjs`.
  - Align `bsim start` with `bsim doctor` on sole profile, `port`, `dsh`, and `assertWorkspace`, while scrubbing `BSIM_WORKSPACE`/`BSIM_HOME` from child `env`.
  - Report corrupt/unreadable/directory `setup.json` as structured `setup-record` FAIL in `doctor`, allow `bsim list` ancestor fallback when inside a valid workspace, and verify direct `W_OK | X_OK` writability in `doctor`.
  - Unset `BSIM_HOME` in `tools/dev/env.sh`.
- **Non-Goals:**
  - Modifying `vendor/dsh/`, `setup --create` order, or `tools/dev/gui.sh`.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-397` | Truncated, `chmod 000`, or directory `setup.json` | `doctor --json` exit 2 empty stdout; `list` in valid ws crashes | `tests/cli/doctor-checks.e2e.mjs :: corrupt unreadable or directory setup.json reports structured doctor JSON FAIL and allows list ancestor fallback` |
| `BUG-399` | Read-only `0555` workspace or `runs/` | `doctor` reports `run-set.ok = true` | `tests/cli/doctor-checks.e2e.mjs :: doctor fails run-set writability on read-only workspace and read-only runs directory` |
| `BUG-400` | Run-set/run-bundle/protected `--workspace` or invalid ambient `BSIM_WORKSPACE` | `start` silently drops to `null` and leaks ambient env to child | `tests/cli/start.e2e.mjs :: start refuses run-set run-bundle and protected workspaces and scrubs ambient BSIM_WORKSPACE` |
| `BUG-401` | Sole custom profile with custom `port`/`dsh` in `setup.json` | `start` falls back to `bizsim`/`3132`/`dsh` | `tests/cli/start.e2e.mjs :: start honors sole custom profile port and dsh invocation recorded in setup.json` |
| `BUG-402` | Multi-profile host booting non-default profile | Reads `bizsim` setup workspace instead of its own profile | `tests/lib/host/host-default-workspace.spec.mjs :: multi-profile host reads its own profileContext setup workspace without cross-reading bizsim` |
| `BUG-403` | Preset `BSIM_HOME` with `tools/dev/env.sh` or `DSH_HOME != BSIM_HOME` host | Bypasses dev-home isolation and causes cross-home split-brain | `tests/checks/dev/fresh-start.test.mjs :: dev env.sh unsets BSIM_HOME and host home resolution avoids cross-home split-brain` |
| `BUG-406` | Protected `BSIM_WORKSPACE` inside `DSH_HOME` | `GET /bizsim/workspace` reports `exists: true` while bootstrap refuses it | `tests/lib/host/host-default-workspace.spec.mjs :: GET /bizsim/workspace refuses protected BSIM_WORKSPACE and matches bootstrapDefaultWorkspace` |

1. **Authoritative host home & profile (`resolveHostHomeAndProfile`)**: Resolves `home` as `options.home ?? profileContext?.home ?? env.DSH_HOME ?? env.BSIM_HOME ?? ~/.dsh` and `profile` as `options.profile ?? profileContext?.name ?? null`, so a booted DSH host never reads a different home or profile from `setup.json`.
2. **Single-owner startup workspace validation (`resolveConfiguredStartupWorkspace`)**: Validates every existing candidate (`BSIM_WORKSPACE`, then `setup.json`) via `assertWorkspace`, skipping refused roots so `GET /bizsim/workspace` and `bootstrapDefaultWorkspace` never disagree.

## Alternatives

- **Keeping separate startup-workspace resolvers in `routes.mjs` and `default-workspace.mjs`:** Rejected because the two copies already drifted on `assertWorkspace` (`BUG-406`), profile scoping (`BUG-402`), and `DSH_HOME`/`BSIM_HOME` precedence (`BUG-403`).

## Risks / Trade-offs

- `tests/cli/setup.e2e.mjs` updated from checking uncaught crash `stderr` to structured `FAIL setup-record` `stdout`; `tests/lib/cockpit/cockpit.e2e.mjs` updated so its isolated home is a sibling of `ws` instead of its parent.
