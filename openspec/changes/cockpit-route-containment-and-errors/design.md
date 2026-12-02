# Design: cockpit-route-containment-and-errors

## Context

The cockpit HTTP layer (`routes.mjs`, `new-case.mjs`, `host/workspace.mjs`, `lib/run-settings.mjs`, `lib/workspace.mjs`, `lib/read.mjs`) had four containment/error-handling gaps where malformed, archived, nested, symlinked, or relative inputs bypassed validation or threw uncaught filesystem exceptions that DSH converted into empty HTTP 400 responses.

## Goals / Non-Goals

- **Goals:**
  - Restrict `session/enter` bindings to direct, non-dot, non-underscore children of `<workspace>/runs/` on project-scoped (non-`cwd-is-run`) sessions, and require absolute `workspace` for `mode="retire"`.
  - Refuse `POST /bizsim/run-settings` when `_run-settings.json` is a symlink, directory/non-regular file, or un-`lstat`-able (`500 settings-unreadable`, disk untouched), while preserving explicit-save repair of corrupt regular JSON (`2026-11-22-read-failure-attribution`).
  - Return structured JSON errors on `ELOOP`/`ENAMETOOLONG`/`EACCES`/`G18` across `/bizsim/projection`, `/bizsim/final`, and `GET /bizsim/run-settings` (including `runsIn` on `chmod 000` `<ws>/runs`).
  - Require absolute `workspace` on `GET/POST /bizsim/run-settings` and `POST /bizsim/cases/new`, and refuse `POST /bizsim/run-settings` on DSH generic `default-workspace`.
- **Non-Goals:**
  - Changing cross-home run root-set read policy (open issue `2026-12-02-cockpit-route-run-root-set-contract`).
  - Reversing `2026-11-22-read-failure-attribution`'s explicit-save overwrite of corrupt regular JSON `_run-settings.json` files.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-379` | `.archive/*`, `runs/sub/*`, `cwd-is-run` session, or relative `retire` workspace | `POST /bizsim/session/enter` returns 200 and mutates binding / archives sessions | `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/session/enter refuses archived, nested, and cwd-is-run sessions and requires absolute workspace for retire` |
| `BUG-380` | Symlink, directory/non-regular, or un-`lstat`-able `_run-settings.json` | `POST /bizsim/run-settings` returns 200 and overwrites disk entry | `tests/lib/cockpit/routes-adversarial.spec.mjs :: POST /bizsim/run-settings refuses symlink, directory, and unreadable _run-settings.json leaving disk unchanged` |
| `BUG-381` | Symlink cycle (`ELOOP`), 300-char segment (`ENAMETOOLONG`), `chmod 000` (`EACCES`) | Read routes throw uncaught errors -> empty HTTP 400 | `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/projection, /bizsim/final, and GET /bizsim/run-settings return structured JSON errors on ELOOP, ENAMETOOLONG, and EACCES` |
| `BUG-383` | Relative `workspace` or `POST` on DSH `default-workspace` | Routes use host `process.cwd()` or write hidden `_run-settings.json` | `tests/lib/cockpit/routes-adversarial.spec.mjs :: /bizsim/run-settings and /bizsim/cases/new require absolute workspace and POST /bizsim/run-settings refuses DSH default-workspace` |

1. **`host/workspace.mjs`**: `runInsideWorkspace` computes `path.relative(canonicalRoot, canonicalRun)` and rejects any path that escapes, equals root, contains a path separator, or starts with `.` or `_`. `enterSession` rejects `isRunDir(workspace)` (`legacy-cwd-is-run`) and non-absolute `requestedWorkspace` in `mode="retire"`. `runsIn` handles `EACCES`/`EPERM`/`ELOOP`/`ENAMETOOLONG` cleanly.
2. **`lib/run-settings.mjs` + `routes.mjs`**: `writeRunSettings` inspects `lstatOrNull(file)` before `fs.mkdirSync` and throws `{ code: 'settings-unreadable' }` when `lstat` fails or the entry is a symlink/non-regular file (preserving explicit-save overwrite of corrupt regular JSON per `2026-11-22-read-failure-attribution`); `routes.mjs` maps `settings-unreadable` to HTTP 500 symmetrically with GET.
3. **`lib/workspace.mjs`, `lib/read.mjs`, `routes.mjs`**: `isDirectoryPath` returns `false` on `ELOOP`/`ENAMETOOLONG`/`EACCES`/`EPERM`; `isRenderableRun` catches `isArtifactReadError`; `runSetRefusal` and `isDshDefaultWorkspace` guard `canonicalPath` against `isArtifactReadError`.
4. **`routes.mjs` + `new-case.mjs`**: Enforce `path.isAbsolute` on `workspace` before `path.resolve`, and check `isDshDefaultWorkspace` on `POST /bizsim/run-settings` returning `400 { code: 'dsh-default-workspace' }`.

## Alternatives

- **Catching everything at the top of `observeRouteErrors`:** Rejected because a blanket catch would hide programming errors (`TypeError`, `ReferenceError`) and lose specific `not-a-run` / `settings-unreadable` / `dsh-default-workspace` machine codes.

## Risks / Trade-offs

- Two existing test assertions lagged behind prior `BUG-373` (`status` field on `cockpit/cases.mjs` rows in `cockpit-cases.e2e.mjs`) and `BUG-382` (`assessment/DECISIONS.md` escaping symlink degrading cleanly in `defensive-coverage.spec.mjs`); both are updated in this change and logged in the Deviation Register.
