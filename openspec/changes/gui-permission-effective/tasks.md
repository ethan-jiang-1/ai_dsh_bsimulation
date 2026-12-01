# Tasks

## 1. Deliver the reach the launcher reports

- [x] 1.1 Red test first: `tests/checks/dev/gui-permission-mode.test.mjs` gains
  "a confined caller is named instead of being reported as the requested mode" and
  "a caller that can write outside its workspace reports the mode as delivered"
  (checks lane, `.test.mjs`), driven through `BSIM_GUI_PROBE_DIR`
- [x] 1.2 `tools/dev/gui.sh` probes the caller's reach once at load, records
  `permission_effective`, and names it in `check`, `--json`, the status line, and
  `runtime/gui.state`; `start` warns with the next step
- [x] 1.3 Boundary kept: `status` and the reuse path adopt the recorded value instead
  of projecting the current shell's probe; the four modes and their validation are
  unchanged; a launch is never refused
- [x] 1.4 Docs: none required — the launcher's own usage text and the dev-environment
  permission-mode table describe the request; the new field is additive

## 2. Sighting

- [x] 2.1 Real entry: from this confined agent shell,
  `bash tools/dev/gui.sh check --permission-mode danger-full-access` prints
  `permission-effective: caller-sandbox (writes outside <repo> are refused; the host
  inherits this shell's sandbox)`; `bash tools/dev/gui.sh status` reports the recorded
  host without that line
- [ ] 2.2 Falsifier: break the probe call; the named regression goes red. Not run by
  hand yet — `pnpm backlog:prove-red` performs it (reverse patch in the card)
- [ ] 2.3 Unconfined sighting: start from a non-sandboxed terminal and confirm the
  plain `permission: <mode>` with no caveat. Blocked: this session is confined

## Delivery Record

- 外部行为: a dev host's declared permission mode is annotated with the reach it will
  actually have, on every surface that states it
- 影响面: `openspec/changes/gui-permission-effective/`,
  `_backlog/bugs/BUG-331-gui-permission-inherits-caller-sandbox.md`,
  `tools/dev/gui.sh`, `tests/checks/dev/gui-permission-mode.test.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shell exit and output shape — a launcher that stops printing a field or
  prints it for an unconfined caller; no schema, persistence, or browser surface
- 选层理由: the claim is made by the launcher's own stdout, and a probe directory
  settles it without a host; a live host start would add the server, the browser, and
  the port to a question about one line of shell
- 台阶: n/a (repo tooling, no pack behavior)
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test
  tests/checks/dev/gui-permission-mode.test.mjs` (red 6/7, green 7/7);
  `bash tools/dev/gui.sh check --permission-mode danger-full-access` and
  `bash tools/dev/gui.sh status` from this confined shell; `bash -n tools/dev/gui.sh`
- 证据坐标: `tests/checks/dev/gui-permission-mode.test.mjs :: a confined caller is
  named instead of being reported as the requested mode`
- 先红检查: without the probe the launcher prints only the requested mode, and the
  regression reads exactly that absence
- 未执行的检查: a start from a non-sandboxed terminal (this session inherits a
  profile, so no such shell is available here) and the L4 human walkthrough

## Deviation Register

- 2.3 is recorded as not run rather than passed: the confirming rung needs a shell this
  session cannot produce; the L0 regression still separates the two branches.
