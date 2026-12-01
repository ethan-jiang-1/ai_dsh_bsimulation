# Proposal: gui-permission-effective

## Why

`tools/dev/gui.sh` starts the host as a detached child of the calling shell. A macOS
sandbox profile crosses fork/exec and `detached: true` only changes the process group, so
a caller that is itself confined — an agent's bash, any sandboxed terminal — hands its own
profile to the host. `DSH_PERMISSION_MODE=danger-full-access` can then only mean "DSH adds
no confinement"; it cannot widen what the caller already had. The launcher nevertheless
recorded and printed `permission: danger-full-access`, and the host's write reach was the
caller's workspace: the spec'd default `<Documents>/deepseek-harness/<leaf>` failed every
write, a case created elsewhere could never bind its session, and `publish` was
unreachable (BUG-331).

## 可观察断言

- 入口: `bash tools/dev/gui.sh check --permission-mode danger-full-access` from a
  confined shell, then a write from the host it would start
- 看到: the launcher names `permission-effective: caller-sandbox` (also in `--json` and
  `runtime/gui.state`) instead of letting the requested mode read as delivered
- 反例: delete the probe call; `tests/checks/dev/gui-permission-mode.test.mjs :: a
  confined caller is named instead of being reported as the requested mode` must go red

## What Changes

- A launch-time probe of the caller's own write reach decides the effective value;
  `check`, `--json`, the status line, and `status` name it when it is narrower than the
  request.
- `start` warns once, with the actionable next step (run the launcher from a
  non-sandboxed terminal); `runtime/gui.state` gains `GUI_PERMISSION_EFFECTIVE`, and two
  documented environment seams (`BSIM_GUI_PROBE_DIR`, `BSIM_GUI_STATE`) let a test drive
  the probe and read a recorded host without touching the live state file.
- 明确不做: no change to what DSH does inside the host (vendor), no new permission mode,
  and no refusal — a confined caller may still start a host that is confined; it just
  stops claiming otherwise.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: tooling-only fix (`skip_specs: true`); no product requirement changes. The
  vendor-side semantics ("`danger-full-access` does not widen an inherited profile") stay
  a host gap, not a spec delta here.

## Impact

- Owner files: `tools/dev/gui.sh`, `tests/checks/dev/gui-permission-mode.test.mjs`,
  `tests/checks/dev/fresh-start.test.mjs`, `docs/engineering/dev-environment.md`
- Compatibility: `runtime/gui.state` gains `GUI_PERMISSION_EFFECTIVE`; `--json` gains
  `permissionEffective`; every existing key keeps its meaning
- Acceptance: the named regression; a confined `check`/`status` names `caller-sandbox`
  while an unconfined probe leaves the plain mode

## Decomposition

- source_issue: `BUG-331-gui-permission-inherits-caller-sandbox`
- change_count: 1
- this_change: primary
- carried_issues: none
- why_this_many: one contract — a launcher must not report a reach it does not deliver
- not_split_because: the probe, the three reporting surfaces, and the warning are one
  claim about one host; BUG-332 is the same wrapper on a different value (the workspace)
  and is owned by the host bootstrap
- landing_order: 1/1

## Change Focus

- primary owner: `tools/dev/gui.sh`
- seam: config
- bounded question: does the launcher name the reach the host will actually have?
- adjacent contracts: `BSIM_WORKSPACE` delivery (BUG-332, landed); DSH's own
  `danger-full-access` semantics (vendor, recorded as a host gap)
- evidence seam: `check` stdout under an injected probe directory
- not in scope: vendor behavior, refusing launches, and the reach of a host started
  before this change
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/gui.sh`
- discovery entry: `bash tools/dev/gui.sh check --permission-mode danger-full-access`
- earliest capture layer: launcher stdout under a probe directory
