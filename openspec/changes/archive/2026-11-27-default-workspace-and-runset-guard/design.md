# Design

## Context

`vendor/dsh/packages/api/workspace-controller/src/default-directory.ts:77` resolves the host default workspace to `<Documents>/deepseek-harness/default-workspace`. DSH or companion plugins may also place hidden metadata subdirectories like `.desk/state.json` inside that folder or inside normal project folders.

## Goals / Non-Goals

- Goals:
  - Return `200 { settings: null, code: 'dsh-default-workspace' }` from `GET /bizsim/run-settings` for `<Documents>/deepseek-harness/default-workspace` as well as `<home>/workspaces/...`.
  - Ignore dot-prefixed hidden directories in `qualifiesAsRunSet`.
- Non-Goals:
  - Do not allow `POST /bizsim/run-settings` writes into DSH default or home directories.
  - Do not require `RUN_RECORD.md` in `qualifiesAsRunSet` (preserve `tests/cli/workspace-resolve.spec.mjs` fixtures).

## Decisions

1. Match `default-workspace` under `deepseek-harness` using both resolved and canonical paths (`path.basename(candidate) === 'default-workspace' && path.basename(path.dirname(candidate)) === 'deepseek-harness'`).
2. Skip `entry.name.startsWith('.')` in `qualifiesAsRunSet` before probing `<entry.name>/state.json`.

## Alternatives

- Require `RUN_RECORD.md` inside `qualifiesAsRunSet`: rejected because legitimate minimal unit fixtures (`makeRunSet` in `workspace-resolve.spec.mjs`) and legacy stubs only create `<case>/state.json`, whereas hidden dot-directories (`.desk`, `.git`, `.dsh`) are never valid case bundles.

## Risks / Trade-offs

- A user intentionally naming a parent folder `deepseek-harness/default-workspace` and using it for settings would see it treated as DSH's default workspace; in practice that directory name is owned by DSH's default-directory contract.
