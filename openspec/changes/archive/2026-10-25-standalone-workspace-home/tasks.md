# Tasks

## 1. Setup and doctor

- [x] 1.1 Add `ensureWorkspaceDocuments(home, profile)` to setup: create `<home>/workspace-documents`, remove an empty `[]` marker, append a quoted `workspace-controller` row unless present, and record the path in `setup.json`; verify with a fake dsh that the profile patch and record contain it.
- [x] 1.2 Add the `workspace-documents` check to `bsim doctor` from `setup.json` (or the home default); verify a missing/unwritable path fails and a clean setup passes.
- [x] 1.3 Update `docs/guides/66-standalone.md` and the pack README with the new first-use path and the explicit case-workspace step; verify the documented `--dump-config` row.

## 2. Evidence and closeout

- [x] 2.1 Run a fresh `bsim setup` + `--dump-config` + a page default-workspace observation; record the path and the unrun case-selection step.
- [x] 2.2 Run the focused setup/doctor tests, `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; add the delivery record and deviation register.

## Delivery Record

- 外部行为: A fresh `bsim setup` writes a quoted `workspace-controller.documentsDirectory` under the home, creates `workspace-documents`, records it in `setup.json`, and `bsim doctor` checks it. The first page turn writes its default workspace under the home.
- 影响面: `scripts/bsim/commands/setup.mjs`, `doctor.mjs`, setup/doctor tests, standalone guide, pack README.
- 实际跑了什么: focused setup/doctor tests (5 pass), `pnpm verify`, `pnpm test`, `pnpm openspec:check`; a fresh setup on a temporary home with `--dump-config` showing the row; a real page turn whose session cwd was `<home>/workspace-documents/deepseek-harness/default-workspace`.
- 未执行的检查: opening a case through the workspace control in the page (the case-selection step is documented, not automated).

## Deviation Register

- The first-use default workspace is still not the case directory; opening a case remains an explicit workspace step. This is a documented boundary, not a hidden registration.
