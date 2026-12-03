# Proposal: dev-gui-launcher-integrity

## Why

Seven dev-launcher bugs in `tools/dev/gui.sh` (`BUG-338`, `BUG-340`, `BUG-348`, `BUG-349`, `BUG-350`, `BUG-404`, `BUG-405`, Family F8) allowed the recorded state file, process signals, log parsing, workspace validation, and caller-reach probe to drift from runtime ground truth: unverified PIDs could be reported `running` and killed on `stop`, switching `--workspace` abandoned the prior host, concurrent sessions shared `runtime/gui.log` and adopted each other's URLs without `--verify` checking the requested workspace, run sets/run bundles/empty `--workspace ""` were accepted, partial state files crashed under `set -u` while trailing-slash/symlink workspace paths defeated reuse, and read-only probe directories were conflated with a caller sandbox.

## 可观察断言

- 入口: `bash tools/dev/gui.sh start|status|stop|check`
- 看到:
  - `status` and `stop` verify `GUI_PID` (or its process group/descendant) owns `GUI_PORT` and `GUI_URL` port matches `GUI_PORT`, refusing to signal unrelated PIDs (`BUG-338`).
  - Switching `--workspace` (or `--no-reuse`) stops the previously recorded owned host before launching a new one (`BUG-340`).
  - Custom `BSIM_GUI_STATE` isolates its log file (`${STATE%.state}.log`), URL extraction matches only the chosen port `:${p}/?token=`, and `--verify` confirms `/bizsim/workspace` matches the requested workspace (`BUG-348`).
  - `--workspace` rejects empty/whitespace strings (`BUG-404`), validates via single-owner `assertWorkspace` refusing run sets, run bundles, and protected roots (`BUG-349`), and canonicalizes paths so trailing slashes/symlinks reuse while missing `GUI_WORKSPACE` in partial state never crashes (`BUG-405`).
  - `probe_caller_reach` distinguishes read-only probe directories (`unknown`) from caller sandboxes (`caller-sandbox`, including macOS nested `sandbox-exec` exit 71) (`BUG-350`).
- 反例: Forged `GUI_PID` leaves the innocent process alive and reports `unhealthy`; `--workspace ""` and `--workspace <ws>/runs` exit non-zero before launching; read-only `0555` probe dir reports `unknown` instead of `caller-sandbox`.

## What Changes

- `tools/dev/gui.sh`:
  - Derive per-state `LOG` when `BSIM_GUI_STATE` is custom, grep only `http://127\.0\.0\.1:${p}/?token=...`, and verify `/bizsim/workspace` matches `$expected_ws` in `verify_gui` (`BUG-348`).
  - Add `pid_owns_port` and `url_port_matches` checks to `healthy()` and `stop_gui()`, refusing to signal unverified PIDs (`BUG-338`).
  - Stop any previously recorded owned host in `start_server()` before launching a replacement (`BUG-340`).
  - Reject empty/whitespace `--workspace` (`BUG-404`), validate & canonicalize via `packages/bizsim-pack/src/lib/workspace.mjs::assertWorkspace` (`BUG-349`), pre-initialize all `GUI_*` variables in `read_state()` and compare canonicalized paths for reuse (`BUG-405`).
  - Upgrade `probe_caller_reach` to check macOS nested `sandbox-exec` (exit 71) / `BSIM_GUI_CALLER_SANDBOX` and distinguish `EPERM` sandbox denials from `EACCES`/`EROFS` read-only probe directories (`BUG-350`).
- `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`, `checks/test/suite-census.json`: add 7 permanent RED→GREEN regressions.
- 明确不做：No edits to `vendor/dsh/`, no product pack runtime changes, and no edits to `~/.dsh` or port `3080`.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/dev/gui.sh`
- Tests: `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`, `checks/test/suite-census.json`
- Compatibility: Default `runtime/gui.state` still logs to `runtime/gui.log`; minimal `freshRoot` test fixtures without `src/lib/workspace.mjs` retain fallback validation; old state files without `GUI_WORKSPACE` or `GUI_PERMISSION_EFFECTIVE` degrade cleanly.
- Acceptance: 7/7 regressions RED before fix and GREEN after; 28/28 dev launcher tests PASS; 7/7 `pnpm backlog:prove-red` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-348-launcher-adopts-another-sessions-token-url`
- change_count: 1
- this_change: none
- carried_issues: `BUG-338-gui-launcher-kills-unverified-pid`, `BUG-340-launcher-abandons-previous-host-on-workspace-switch`, `BUG-349-launcher-accepts-run-set-as-workspace`, `BUG-350-permission-effective-probe-conflates-read-only-dir-with-sandbox`, `BUG-404-gui-launcher-empty-workspace-resolves-to-repo-root`, `BUG-405-gui-launcher-partial-state-crashes-start-and-unnormalized-workspace-breaks-reuse`
- why_this_many: All 7 bugs live in `tools/dev/gui.sh` and jointly govern launcher state/PID/port/log/workspace/reach integrity (Family F8).
- not_split_because: `pid_owns_port`, `read_state`, `validate_workspace`, per-state `LOG`, and `start_server` reuse/switch flow directly interact in one script.
- landing_order: 2/2

## Change Focus

- primary owner: `tools/dev/gui.sh`
- seam: distribution
- bounded question: Ensure `tools/dev/gui.sh` verifies PID port ownership, stops prior hosts on workspace switch, isolates logs/URLs per state, enforces `assertWorkspace` & path canonicalization, and distinguishes read-only probe directories from caller sandboxes.
- adjacent contracts: `platform/deployment::One workspace resolver separates workspace roots from run sets`
- evidence seam: `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`
- not in scope: CLI/host deployment alignment (landed in C6a) and `setup --create` order issue.
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/gui.sh`
- discovery entry: `bash tools/dev/gui.sh start|status|stop|check`
- earliest capture layer: `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`
