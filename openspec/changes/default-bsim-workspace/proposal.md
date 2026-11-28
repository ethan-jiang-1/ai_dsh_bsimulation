# Proposal: default-bsim-workspace

## Why

When BizSim launches in a fresh DSH profile, DSH's `workspace-controller` creates `<Documents>/deepseek-harness/default-workspace` (hardcoded in read-only `vendor/dsh`). In practice, that generic DSH directory accumulates unrelated historical experiments and `.desk/state.json` files, while BizSim's `/bizsim/run-settings` route refuses it with `code: 'dsh-default-workspace'` so run settings and interface `locale` handoff cannot persist there. Users need a dedicated `default-bsim-workspace` directory isolated from DSH's generic `default-workspace` without modifying `vendor/dsh/`.

## 可观察断言

- 入口: Starting `dsh --profile bizsim` in a fresh home (or `pnpm dev:gui`), and opening the BizSim Cockpit `Settings` / `Cases` surfaces when on `default-workspace` or `default-bsim-workspace`
- 看到: A fresh home registers `default-bsim-workspace` before DSH falls back to `default-workspace`, `/bizsim/run-settings` reads/writes `runs/_run-settings.json` and syncs interface `locale` in `default-bsim-workspace`, and an existing home on `default-workspace` sees a bilingual one-click action to create/register and switch to `default-bsim-workspace`.
- 反例: Removing `installDefaultWorkspaceBootstrap` or `/bizsim/workspace/default` makes `tests/lib/host/host-default-workspace.spec.mjs` and `tests/contracts/cockpit-settings-client.spec.mjs` fail red.

## What Changes

- Add a host-side default BizSim workspace module (`packages/bizsim-pack/src/host/default-workspace.mjs`) wired into `packages/bizsim-pack/src/index.js` that resolves `<Documents>/deepseek-harness/default-bsim-workspace`, validates boundaries through `assertWorkspace`, bootstraps a fresh empty DSH `workspaceRegistry` (preferring explicit `BSIM_WORKSPACE` -> `setup.json` -> `default-bsim-workspace`, gated off by `BSIM_AUTO_DEFAULT_WORKSPACE=0`), and powers a bounded `POST /bizsim/workspace/default` route.
- Keep `GET /bizsim/run-settings` returning `{ settings: null, code: 'dsh-default-workspace' }` for DSH's generic `default-workspace` and `<home>/workspaces/*`, while allowing full settings persistence and `locale` handoff in `default-bsim-workspace`, and expose a bilingual one-click "Use default-bsim-workspace" action in Cockpit `SettingsTab` (when `dsh-default-workspace`) and `Cases` empty state.
- Update `tools/dev/gui.sh` to default its dev workspace to gitignored `runtime/default-bsim-workspace` instead of the repository root (still respecting explicit `--workspace`), and set `BSIM_AUTO_DEFAULT_WORKSPACE=0` in `checks/release/profile-smoke.mjs`.
- 明确不做：Does not edit `vendor/dsh/` (strictly read-only), does not delete or auto-migrate existing user workspaces or cases under `default-workspace` (migration stays on `bsim adopt`), does not change `bsim setup`/`bsim start` no-workspace CLI contracts, and does not alter `GET /bizsim/workspace` read-only `env -> setup -> null` semantics.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `host-boundary`: Host fresh-home bootstrap registers `default-bsim-workspace` (or configured workspace) via public `workspaceRegistry` and exposes `POST /bizsim/workspace/default` to ensure and register it idempotently.
- `cockpit`: `default-bsim-workspace` supports full `/bizsim/run-settings` persistence and `locale` sync without triggering `dsh-default-workspace`, while generic `default-workspace` stays neutral and offers a bilingual one-click switch to `default-bsim-workspace` in `SettingsTab` and `Cases`.

## Impact

- Owner files: `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `tools/dev/gui.sh`, `checks/release/profile-smoke.mjs`, `docs/reference/spec-trace.md`, `docs/engineering/dev-environment.md`, `docs/distribution/standalone.md`, `docs/architecture/data-and-storage.md`
- Compatibility: Backwards-compatible. Existing homes with registered workspaces or cases under `default-workspace` remain untouched; `GET /bizsim/workspace` and `dsh-default-workspace` contracts remain intact; `bsim setup` and `bsim start` CLI semantics remain intact.
- Acceptance: `tests/lib/host/host-default-workspace.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`, `pnpm verify`, `pnpm test`, and live isolated `dev:gui` route verification.

## Decomposition

- source_issue: `2026-11-28-default-bsim-workspace`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One bounded user-facing isolation change spanning host bootstrap/route (`host-boundary`) and cockpit settings/switching (`cockpit`) within the 2-capability ceiling.
- not_split_because: The host default-workspace bootstrap/route and cockpit one-click switch + settings acceptance deliver one cohesive promise; splitting them would ship an incomplete half without standalone user value.
- landing_order: default-bsim-workspace

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/default-workspace.mjs` + `packages/bizsim-pack/src/cockpit/routes.mjs` + `packages/bizsim-pack/src/client/surfaces/`
- seam: ui
- bounded question: How does BizSim isolate its default workspace as `default-bsim-workspace` (fresh boot, existing-home switch, and dev launcher) without modifying `vendor/dsh/` or breaking existing workspace/settings contracts?
- adjacent contracts: `host-boundary` (`GET /bizsim/workspace`, `vendor/dsh` read-only), `cockpit` (`dsh-default-workspace` neutral settings handling, bilingual dictionaries), `deployment` (`bsim setup`/`bsim start` workspace resolution, `assertWorkspace` boundaries)
- evidence seam: `tests/lib/host/host-default-workspace.spec.mjs` + `tests/contracts/cockpit-settings-client.spec.mjs` + `tests/checks/dev/gui-permission-mode.test.mjs` + isolated `dev:gui` HTTP check
- not in scope: Modifying `vendor/dsh/`, deleting or auto-migrating historical `default-workspace` cases, changing `bsim setup`/`bsim start` CLI defaults
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/default-workspace.mjs`
- discovery entry: `dsh --profile bizsim` / Cockpit `Settings` and `Cases` / `pnpm dev:gui`
- earliest capture layer: `tests/lib/host/host-default-workspace.spec.mjs` + `tests/contracts/cockpit-settings-client.spec.mjs`
