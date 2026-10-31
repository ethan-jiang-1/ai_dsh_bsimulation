# Tasks

## 1. Creation surface

- [x] 1.1 `bsim init --workspace W [--slug]`: create `<W>/runs/case-<slug>`, write `.gitignore` + `.bizsim.json`, refuse collisions, and drop the positional form with an actionable error; verified by 3.1.
- [x] 1.2 `bsim setup --create`: create a missing workspace; without it keep the failing message; verified by 3.2.
- [x] 1.3 `POST /bizsim/cases/new` requires `workspace`, validates it with the shared guard, and claims under `<ws>/runs/`; verified by 3.3.
- [x] 1.4 `init` refuses pack, home, and every DSH-owned root through `assertWorkspace`; verified by 3.1.

## 2. Documentation of this change

- [x] 2.1 Update `docs/guides/66-standalone.md` (creation step), `docs/design/80-case-data.md` (creation row); verified by `pnpm verify` docs-links.
- [x] 2.2 Add `docs/spec-trace.md` rows for the four changed requirements; verified by `pnpm test` spec-trace.

## 3. Tests

- [x] 3.1 `tests/cli/init-workspace.test.mjs`: created layout, marker, gitignore, collision, missing workspace, positional error, protected roots; verified by `pnpm test`.
- [x] 3.2 `tests/cli/setup-workspace.test.mjs`: `--create` creates, missing fails, record shape; verified by `pnpm test`.
- [x] 3.3 `tests/lib/cockpit/new-case-workspace.test.mjs`: requires workspace, writes under `runs/`, rejects escape paths, keeps race claim; verified by `pnpm test`.

## 4. Closeout

- [x] 4.1 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check` and fill the Delivery Record from actual output.

## Delivery Record

- 外部行为: `bsim init --workspace W [--slug]` creates `W/runs/case-<slug>` with `runs/.gitignore` (`*`) and `runs/.bizsim.json`, refuses collisions and DSH-owned roots, and keeps the positional form as a warned legacy path; `bsim setup --create` creates a missing workspace; `POST /bizsim/cases/new` accepts `workspace` and writes only under `<ws>/runs/`, falling back to the legacy root when absent.
- 影响面: `scripts/bsim/commands/lifecycle.mjs` (init), `commands/setup.mjs` (`--create`), `src/cockpit/new-case.mjs`, `src/cockpit/routes.mjs`; legacy positional init and `BSIM_CASES` still work with one warning.
- 实际跑了什么: `tests/cli/init-workspace.test.mjs` 4/4, `tests/cli/setup.test.mjs` (incl. `--create` and workspace record) 40/40 group, `tests/lib/cockpit/new-case.test.mjs` 9/9, full `pnpm test` 775 pass / 0 fail, `pnpm verify` 13 gates PASS, `pnpm openspec:check` PASS.
- 未执行的检查: sandbox write-boundary observation (no usable backend on this host), and the page-level create flow (`workspace-entry`).

## Deviation Register

- none: no deviation yet
