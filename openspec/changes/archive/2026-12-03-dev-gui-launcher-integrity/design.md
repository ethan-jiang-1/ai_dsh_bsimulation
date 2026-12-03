# Design: dev-gui-launcher-integrity

## Context

`tools/dev/gui.sh` wraps the isolated dev Web GUI lifecycle (`start`, `status`, `stop`, `restart`, `check`). Previously it trusted `kill -0 "$GUI_PID"` without verifying port ownership, left old hosts running when switching workspaces, shared a single `runtime/gui.log` across all `BSIM_GUI_STATE` sessions, accepted run sets/run bundles/empty `--workspace ""`, crashed on partial state files lacking `GUI_WORKSPACE` under `set -u`, compared unnormalized workspace strings, and treated any unwritable `BSIM_GUI_PROBE_DIR` as `caller-sandbox`.

## Goals / Non-Goals

- **Goals:**
  - Anchor `healthy()` and `stop_gui()` on real PID-to-port ownership (`pid_owns_port`, supporting process-group/descendant listeners for `pnpm`-wrapped `source` mode) and URL-to-port parity (`url_port_matches`).
  - Stop any owned prior host in `start_server()` before launching a replacement on workspace switch or `--no-reuse`.
  - Isolate `LOG` per `BSIM_GUI_STATE`, match only `:${p}/?token=`, and check `/bizsim/workspace` against the requested workspace in `verify_gui`.
  - Reject empty `--workspace`, validate through `packages/bizsim-pack/src/lib/workspace.mjs::assertWorkspace`, pre-initialize `GUI_*` in `read_state()`, and canonicalize paths for reuse.
  - Distinguish POSIX read-only probe directories (`unknown`) from caller sandboxes (`caller-sandbox`, via `EPERM` or macOS nested `sandbox-exec` exit 71).
- **Non-Goals:**
  - Modifying `vendor/dsh/`, `~/.dsh`, or port `3080`.

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-338` | State `GUI_PID` points to unrelated live process while another host listens on `GUI_PORT` | `status` says `running` and `stop` kills innocent PID | `tests/checks/dev/fresh-start.test.mjs :: gui launcher refuses to report running or kill an unrelated pid that does not own the recorded port` |
| `BUG-340` | Switching `--workspace` on existing healthy state | Second host started while prior host orphaned | `tests/checks/dev/fresh-start.test.mjs :: gui launcher stops the previous host when switching to a different workspace` |
| `BUG-348` | Custom `BSIM_GUI_STATE` concurrent starts or mismatched `/bizsim/workspace` on `--verify` | Shared `runtime/gui.log` adopts wrong port URL; `--verify` ignores workspace | `tests/checks/dev/fresh-start.test.mjs :: gui launcher isolates logs per state file matches own port URL and verifies requested workspace` |
| `BUG-349` | Passing `<ws>/runs`, `<ws>/runs/case-x`, or `packages/bizsim-pack` as `--workspace` | Launcher accepts path refused by host `assertWorkspace` | `tests/checks/dev/fresh-start.test.mjs :: gui launcher refuses run sets run bundles and protected roots as workspace` |
| `BUG-350` | Read-only `0555` `BSIM_GUI_PROBE_DIR` or sandboxed caller with writable probe dir | Misdiagnoses read-only dir as `caller-sandbox` or overclaims delivery | `tests/checks/dev/gui-permission-mode.test.mjs :: probe distinguishes read-only probe directory from caller sandbox` |
| `BUG-404` | `--workspace ""` or whitespace-only | `cd "" && pwd` resolves to repo root | `tests/checks/dev/fresh-start.test.mjs :: gui launcher rejects empty workspace argument instead of resolving to repo root` |
| `BUG-405` | State missing `GUI_WORKSPACE`, or trailing-slash/symlink workspace on repeat `start` | `unbound variable` crash; duplicate host spawned | `tests/checks/dev/fresh-start.test.mjs :: gui launcher survives missing GUI_WORKSPACE in partial state and reuses normalized workspace paths` |

## Alternatives

- **Reimplementing `assertWorkspace` in bash:** Rejected to avoid a shadow contract; `tools/dev/gui.sh` imports `packages/bizsim-pack/src/lib/workspace.mjs::assertWorkspace` via `node` directly (with minimal fallback only for synthetic test checkouts lacking `src/lib/workspace.mjs`).

## Risks / Trade-offs

- On minimal environments lacking both `lsof` and `ss`, `pid_owns_port` falls back to `kill -0` after checking numeric PID; macOS and standard Linux runners provide `lsof` or `ss`.
