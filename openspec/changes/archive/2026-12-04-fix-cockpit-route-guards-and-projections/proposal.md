# Proposal: fix-cockpit-route-guards-and-projections

## Why

Five cockpit read/write route and projection consistency defects share the `cockpit/projection` contract:
1. `/bizsim/projection` (`projectionRoute`) and `/bizsim/final` (`finalRoute`) in `cockpit/routes.mjs` only checked leaf `FINAL.md` symlinks (in `/final`) or relied on `isRunDir` (`statSync`) without refusing symlinked `run` directories or symlinked `runs/` parents (`BUG-452`, `BUG-475`), allowing `?run=<symlink-to-outside-case>` to leak external cases.
2. `POST /bizsim/cases/new` (`newCaseRoute` / `createCase`) lacked the `isDshDefaultWorkspace` guard already enforced on `/bizsim/run-settings` and `/bizsim/intake/import`, writing cases into `deepseek-harness/default-workspace` (`BUG-453`).
3. `POST /bizsim/run-settings` passed unknown non-empty `locale` values (e.g. `"fr"`) into `writeRunSettings`, returning `HTTP 200` with `locale: null` instead of `400 invalid-settings-value` (`BUG-454`).
4. `buildProcessDetail` (`cockpit/process.mjs`) treated only `accepted_working_view` as `'done'` in `stageOf`, marking closed v10+ runs with `status: 'closed_unpublished'` as `'active'` (`BUG-436`).

## 可观察断言

- 入口: `GET /bizsim/projection`、`GET /bizsim/final`、`POST /bizsim/cases/new`、`POST /bizsim/run-settings`、`buildProcessDetail`
- 看到: Symlinked `run` or `runs/` directories fail `/bizsim/projection` and `/bizsim/final` with `400` (`symlink-run`/`symlink-runs`); `POST /bizsim/cases/new` and `createCase` refuse DSH default workspace with `400` `dsh-default-workspace`; `POST /bizsim/run-settings` rejects invalid `locale` with `400` `{ code: 'invalid-settings-value', field: 'locale' }`; closed runs with `closed_unpublished` render stage `'done'`.
- 反例: reverting any of these guards or `closed_unpublished` stage equality fails the corresponding regression tests in `routes-adversarial.spec.mjs` or `cockpit-process.spec.mjs`.

## What Changes

- Export shared `isDshDefaultWorkspace` in `packages/bizsim-pack/src/cockpit/routes.mjs` (or reuse inside `newCaseRoute` / `createCase` via `host/default-workspace.mjs`) and enforce it inside `createCase` (`cockpit/new-case.mjs`) + forward `error.code` in `newCaseRoute`.
- Add `symlinkedRunRefusal` in `packages/bizsim-pack/src/cockpit/routes.mjs` shared by `projectionRoute` and `finalRoute`.
- Validate explicit non-null/non-empty `locale` in `POST /bizsim/run-settings` against `LOCALE_VALUES` (returning `400` `invalid-settings-value`, `field: 'locale'`) while preserving direct `writeRunSettings` library compatibility.
- Mark `closed` phase `stage: 'done'` for both `'accepted_working_view'` and `'closed_unpublished'` in `packages/bizsim-pack/src/cockpit/process.mjs`.
- 明确不做：不修改 `writeRunSettings` 直接调用的向后兼容行为（`run-settings.spec.mjs` 已锁定），不检查 macOS 系统级祖先链接（`/var`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/cockpit/new-case.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`
- Compatibility: backward-compatible across all existing valid routes, workspaces, and `writeRunSettings` callers.
- Acceptance: `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/lib/cockpit/new-case.e2e.mjs`, `tests/lib/run/run-settings.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-452-projection-route-follows-symlinked-run-outside-workspace`
- change_count: 1
- this_change: none
- carried_issues: `BUG-475-final-route-follows-symlinked-run-outside-workspace`, `BUG-453-cases-new-allows-write-into-dsh-default-workspace`, `BUG-454-run-settings-invalid-locale-silently-nullified`, `BUG-436-process-closed-run-shows-active-stage`
- why_this_many: All five bugs tighten input guards and read/write projection parity under `cockpit/projection`.
- not_split_because: Four live directly in `cockpit/routes.mjs` (plus `new-case.mjs`), and `BUG-436` shares the same cockpit detail projection contract.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: protocol
- bounded question: Do cockpit read/write routes reject symlinked cases and DSH default-workspace / bad locale writes consistently, and project `closed_unpublished` as `done`?
- adjacent contracts: `packages/bizsim-pack/src/lib/run-settings.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: client React components (`cockpit/ui`), host session recovery (archived)
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/projection/spec.md`
- discovery entry: `packages/bizsim-pack/src/cockpit/routes.mjs`
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.mjs`
