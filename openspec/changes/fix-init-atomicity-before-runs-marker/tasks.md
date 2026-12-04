# Tasks

## 1. Atomic init preflight

- [x] 1.1 Add red regression test in `tests/cli/init-workspace.e2e.mjs` for `BUG-447` and confirm it fails RED.
- [x] 1.2 Validate rendered `RUN.md` question before `fs.mkdirSync(parent)` in `packages/bizsim-pack/src/lib/init.mjs` and defer fresh `runs/` bootstrap markers until after `initRun` in `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`.
- [x] 1.3 Run `tests/cli/init-workspace.e2e.mjs`, `tests/cli/ingest-init.spec.mjs`, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red`, and independent review.

## 2. Sighting

- [x] 2.1 Real entry: `bsim init --workspace <clean> --bp <bp> --type quick_review --question "## Not a valid question"` leaves zero `runs/` residue.
- [x] 2.2 Falsifier: restore eager `ensureRunsDir`/`writeRunSetMarker`; `init-workspace.e2e.mjs` and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: `bsim init` validates `--question` structure before touching `<workspace>/runs/` and creates `runs/.bizsim.json` / `.gitignore` only after staging commits on a fresh workspace.
- 影响面: `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `tests/cli/init-workspace.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol / CLI init workspace residue on validation failure
- 选层理由: `tests/cli/init-workspace.e2e.mjs` runs real `bsim init` CLI subprocesses on temp workspaces and is the existing lane for `init` bootstrap behavior.
- 台阶: 2
- 实际跑了什么: `node --test tests/cli/init-workspace.e2e.mjs tests/cli/ingest-init.spec.mjs tests/lib/cockpit/new-case.e2e.mjs` (pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/cli/init-workspace.e2e.mjs`
- 先红检查: `init refuses structural --question without creating runs/ or .bizsim.json` confirmed RED (`true !== false`) before fix
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped to `init.mjs` and `lifecycle.mjs` preflight order.
