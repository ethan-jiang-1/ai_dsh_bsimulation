# Tasks

## 1. Deliver the workspace the launcher reports

- [x] 1.1 Red test first: `tests/lib/host/host-default-workspace.spec.mjs` asserts an
  explicit `BSIM_WORKSPACE` is registered on a populated home, the existing workspace and
  default survive, and a second start reports `already-registered` (`.spec.mjs`, lib lane)
- [x] 1.2 `bootstrapDefaultWorkspace` reads the configured launch workspace before the
  history guard and registers it (never re-defaults) when it came from the environment
- [x] 1.3 Boundary kept: `setup.json` still short-circuits on a non-empty home, the fresh
  home bootstrap and `BSIM_AUTO_DEFAULT_WORKSPACE=0` are untouched
- [x] 1.4 End-to-end: `bash tools/dev/gui.sh --restart` registers the repo workspace; the
  case created there appears on the Cases page
- [x] 1.5 Docs: none — the requirement already names `BSIM_WORKSPACE` first in the chain

## 2. Sighting

- [x] 2.1 Real entry: `bash tools/dev/gui.sh --json` → `workspace: <repo>/runtime/default-bsim-workspace`;
  host registry gains that path; Cases shows `case-bh-a-case` (before: invisible, footed as
  `另有工作区不是案件: 1`)
- [x] 2.2 Falsifier: `git stash push packages/bizsim-pack/src/host/default-workspace.mjs`;
  the regression goes red (`actual: 'not-empty'`); restore and re-run

## Delivery Record

- 外部行为: the workspace a dev launcher reports is registered by the host, so cases
  created there are visible; the user's own default workspace is unchanged
- 影响面: `openspec/changes/launcher-workspace-registration/`,
  `_backlog/bugs/BUG-332-gui-workspace-ignored-on-nonempty-home.md`,
  `checks/test/suite-census.json`
  (the implementation and its spec landed in commit `1b6c25a5`)
- 验收面: L0
- 证据等级: deterministic test
- 失败类: the host bootstrap is the one owner of startup workspace selection; a wrong
  precedence would move every user's landing workspace, so the boundary cases are named
- 选层理由: the contract is "is this path registered", which a fake registry answers
  directly; the page is the confirming rung above it
- 台阶: n/a (host bootstrap, no pack behavior beyond workspace selection)
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test
  tests/lib/host/host-default-workspace.spec.mjs` (6/6);
  `bash tools/dev/gui.sh --restart` then the registry read (3 workspaces, user default
  unchanged); the Cases page render; `pnpm verify:fast`;
  `pnpm backlog:prove-red BUG-332-gui-workspace-ignored-on-nonempty-home`
- 证据坐标: `tests/lib/host/host-default-workspace.spec.mjs :: bootstrap registers an
  explicit BSIM_WORKSPACE on a populated home without re-defaulting`
- 先红检查: without the branch the bootstrap returns `not-empty` and the registry never
  sees the launcher's path — the regression reads exactly that
- 未执行的检查: a Windows start (no host change depends on the platform) and the L4 human
  walkthrough

## Deviation Register

- none: the live host needed a restart to load the changed module; that is a dev step
