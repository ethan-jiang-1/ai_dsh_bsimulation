# Design: fix-init-atomicity-before-runs-marker

## Context

Pure CLI + domain init path (`lifecycle.mjs` + `init.mjs`). Conforms to `platform/deployment::Case creation writes atomically under the workspace run set`.

## Goals / Non-Goals

- Goals: Validate rendered `RUN.md` question syntax before creating `parent` (`runs/`) and defer creating `runs/.bizsim.json` / `.gitignore` until `initRun` commits when `runs/` did not already exist.
- Non-Goals: Do not weaken symlink guards on pre-existing `runs/` directories.

## Decisions

1. Extract `assertRenderableRunMd(template, state, question)` in `init.mjs` and invoke it before `fs.mkdirSync(parent, { recursive: true })` (reused by `writeRunMd` so validation logic lives in one place).
2. In `lifecycle.mjs`, check `runsExisted = fs.existsSync(runs)`; run `ensureRunsDir`/`writeRunSetMarker` before `initRun` if `runsExisted` (preserving symlink refusal on pre-existing bootstrap files) and after `initRun` if `!runsExisted`.

## Alternatives

- `rmSync(runs)` in `catch` when `!runsExisted`: riskier than not creating `runs/` until preflight checks pass.

## Risks / Trade-offs

- None; reading `scaffold/templates/run/RUN.md` happens synchronously in-process and validates deterministically.

## Migration Plan

`none`
