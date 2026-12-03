# Proposal: home-profile-doctor-and-start-alignment

## Why

Seven F2a environment/host-boundary bugs (`BUG-397`, `BUG-399`, `BUG-400`, `BUG-401`, `BUG-402`, `BUG-403`, `BUG-406`) stem from divergent home, profile, setup-record, and workspace-validation logic across CLI (`doctor`, `start`, `list`), dev isolation (`tools/dev/env.sh`), and the running DSH host (`default-workspace.mjs`, `cockpit/routes.mjs`).

## 可观察断言

- 入口: `bsim doctor --json`, `bsim list --json`, `bsim start --dry-run`, `source tools/dev/env.sh`, `bootstrapDefaultWorkspace`, `GET /bizsim/workspace`
- 看到:
  - Corrupt, unreadable, or directory `setup.json` yields structured `doctor --json` output with `setup-record` `ok: false` (exit 1) and lets `bsim list` inside a valid workspace fall back to its ancestor workspace.
  - Read-only `0555` workspaces and read-only `0555` `runs/` directories fail `doctor`'s `run-set` writability check instead of climbing to a writable parent.
  - `bsim start` refuses run sets, run bundles, and protected roots on `--workspace`, scrubs ambient `BSIM_WORKSPACE`/`BSIM_HOME` from child `env` when unresolved, and honors sole recorded profile, `port`, and `dsh` in `setup.json`.
  - Running hosts resolve home and profile from `ctx.get('profileContext')` / `DSH_HOME` (never cross-reading `bizsim` or `BSIM_HOME`), `GET /bizsim/workspace` validates candidates through `assertWorkspace` matching `bootstrapDefaultWorkspace`, and `tools/dev/env.sh` unsets `BSIM_HOME`.
- 反例: `bsim list` outside any workspace with corrupt `setup.json` still exits 2 naming `invalid setup.json`; explicit `--profile`/`--port`/`--dsh` still override `setup.json`; `bsim start --dry-run` with no workspace still emits `workspace: null`.

## What Changes

- `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`: catch `setup.json` errors into structured `setup-record` check (`BUG-397`); replace climbing `writableParent` with direct `isWritableDir` (`W_OK | X_OK`) checks on `runSet` or `workspace` (`BUG-399`).
- `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`: keep `readSetup(home)` inside the `try/catch` in `resolveWorkspace` and fall back to qualifying ancestor workspaces before rethrowing `setupError` (`BUG-397`).
- `packages/bizsim-pack/scripts/bsim/commands/start.mjs`: resolve sole recorded profile, `port`, and `dsh` from `setup.json` (`BUG-401`); validate workspaces through `assertWorkspace` and scrub `BSIM_WORKSPACE`/`BSIM_HOME` from child `env` (`BUG-400`).
- `packages/bizsim-pack/src/host/default-workspace.mjs` & `packages/bizsim-pack/src/cockpit/routes.mjs`: add single-owner `resolveHostHomeAndProfile` and `resolveConfiguredStartupWorkspace` shared by `bootstrapDefaultWorkspace`, `workspaceRoute`, and `workspaceOfRequest` (`BUG-402`, `BUG-403`, `BUG-406`).
- `tools/dev/env.sh`: `unset BSIM_HOME` when forcing `DSH_HOME=runtime/harness-home` (`BUG-403`).
- 明确不做：No edits to `vendor/dsh/`, no changes to `setup --create` order (open issue `2026-12-03-setup-create-spec-vs-test-contradiction`), and no edits to `tools/dev/gui.sh` (handled in C6b).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/scripts/bsim/commands/start.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `tools/dev/env.sh`
- Tests: `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/cli/setup.e2e.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `tests/checks/dev/fresh-start.test.mjs`, `checks/test/suite-census.json`
- Compatibility: Preserves schema-1/schema-2 `setup.json`, multi-profile registries, no-workspace `bsim start`, and non-existent-path `exists: false` on `GET /bizsim/workspace`.
- Acceptance: 7/7 new regressions RED before fix and GREEN after; 7/7 `pnpm backlog:prove-red` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-400-bsim-start-silently-drops-runset-workspace-and-leaks-ambient-env`
- change_count: 1
- this_change: none
- carried_issues: `BUG-397-corrupt-setup-json-crashes-doctor-and-list-ancestor-fallback`, `BUG-399-doctor-reports-pass-on-readonly-workspace-and-runs`, `BUG-401-bsim-start-ignores-recorded-setup-profile-port-and-dsh`, `BUG-402-multi-profile-host-reads-default-bizsim-setup-workspace`, `BUG-403-dev-env-sh-leaves-bsim-home-set-bypassing-dev-home-isolation`, `BUG-406-workspace-route-reports-refused-protected-env-workspace-as-exists-true`
- why_this_many: All 7 cards belong to the F2a home/profile/setup/workspace single-truth boundary across CLI (`doctor`/`start`/`list`), `tools/dev/env.sh`, and host (`default-workspace`/`routes`).
- not_split_because: `resolveHostHomeAndProfile` and `resolveConfiguredStartupWorkspace` jointly solve `BUG-402`/`403`/`406`, and `doctor`/`start`/`list` share the same `setup.json` and `assertWorkspace` boundaries.
- landing_order: 1/2

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/scripts/bsim/commands/start.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `tools/dev/env.sh`
- seam: distribution
- bounded question: Keep CLI (`doctor`/`start`/`list`), `tools/dev/env.sh`, and host (`bootstrapDefaultWorkspace`/`GET /bizsim/workspace`) aligned on one home, profile, `setup.json`, and `assertWorkspace` truth source.
- adjacent contracts: `platform/deployment::Doctor reports environment readiness and data inventory`, `platform/deployment::bsim start resolves a workspace and launches the native profile`, `platform/host-boundary::The host half binds a session to its run bundle`
- evidence seam: `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `tests/checks/dev/fresh-start.test.mjs`
- not in scope: `tools/dev/gui.sh` launcher bugs (C6b) and `setup --create` ordering issue (`2026-12-03-setup-create-spec-vs-test-contradiction`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/default-workspace.mjs`
- discovery entry: `bsim doctor --json`, `bsim start --dry-run`, `bsim list --json`, `GET /bizsim/workspace`, `source tools/dev/env.sh`
- earliest capture layer: `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `tests/checks/dev/fresh-start.test.mjs`
