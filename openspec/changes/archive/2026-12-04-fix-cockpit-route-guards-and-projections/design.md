# Design: fix-cockpit-route-guards-and-projections

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-452` | `GET /bizsim/projection?run=<symlink>` | Follows symlinked `run` or `runs/` outside workspace | `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/projection and /bizsim/final refuse symlinked run and symlinked runs directories` |
| `BUG-475` | `GET /bizsim/final?run=<symlink>` | Follows symlinked `run` directory to external `FINAL.md` | Same test (`routes-adversarial.spec.mjs`) |
| `BUG-453` | `POST /bizsim/cases/new` or `createCase` on `deepseek-harness/default-workspace` | Writes case into forbidden DSH default workspace | `tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/cases/new refuses DSH default-workspace without creating case directories` |
| `BUG-454` | `POST /bizsim/run-settings` with `locale: "fr"` | Returns 200 with `locale: null` instead of 400 | `tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/run-settings rejects invalid locale with 400 while allowing omitted, null, empty, zh, and en` |
| `BUG-436` | `buildProcessDetail` on `phase: 'closed', status: 'closed_unpublished'` | Marks `closed` phase stage `'active'` instead of `'done'` | `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail marks closed stage done for both accepted_working_view and closed_unpublished` |

## Context

Pure cockpit server-side route handlers (`routes.mjs`, `new-case.mjs`) and read projection (`process.mjs`).

## Goals / Non-Goals

- Goals: Fail closed with `400 symlink-run`/`symlink-runs` on symlinked `run`/`runs/` segments in `/projection` and `/final`; unify `isDshDefaultWorkspace` across `new-case.mjs` and `routes.mjs`; enforce `LOCALE_VALUES` on POST `/bizsim/run-settings`; align `stageOf` with `'closed_unpublished'`.
- Non-Goals: Altering `writeRunSettings` tolerant normalization tested directly by `tests/lib/run/run-settings.spec.mjs`.

## Decisions

1. `symlinkedRunRefusal(run)` uses `lstatOrNull` on `path.resolve(run)` (`symlink-run`) and `path.dirname(path.resolve(run))` (`symlink-runs`) — avoiding macOS `/var -> /private/var` ancestor false positives while stopping symlinked case or `runs` directories cleanly before `isRunDir` runs. Also check `runFrom(req)` when expanding `?run=<ws>` so a symlinked `<ws>/runs` doesn't sneak through, Wait: `runFrom` calls `resolveRunForSession`, whose `runsIn` already uses `runSetDir(ws)` (`lstatSync` refuses `symlink-runs`), and if `lstatOrNull(path.resolve(value))?.isSymbolicLink()` we skip expanding `<ws>`.
2. Export `isDshDefaultWorkspace` from `host/default-workspace.mjs` (replacing the private copy in `routes.mjs`) so `cockpit/new-case.mjs::createCase`, `newCaseRoute`, `runSettingsRoute`, and `intakeImportRoute` all share ONE single-owner check. Forward `error.code` in `newCaseRoute` errors.
3. In `runSettingsRoute` POST handler, validate explicit `'locale' in payload.settings` when `locale !== null && locale !== undefined && locale !== ''` against `LOCALE_VALUES` (`['zh', 'en']`), returning `400 { error, code: 'invalid-settings-value', field: 'locale' }`.
4. In `cockpit/process.mjs::stageOf`, return `'done'` when `phase.id === 'closed' && (state?.status === 'accepted_working_view' || state?.status === 'closed_unpublished')`.

## Alternatives

- Rejecting invalid `locale` inside `writeRunSettings`: rejected because `tests/lib/run/run-settings.spec.mjs:105` asserts `writeRunSettings` preserves `'en'` for direct callers passing `'fr'`.

## Risks / Trade-offs

- None; strictly additive guards and status parity.

## Migration Plan

`none`
