# L1 UI turn evidence — BizSim Lead

- date: 2026-10-21
- kind: **controlled observation**, not a keyless regression gate
- profile: `bizsim` (dev home `runtime/harness-home`)
- session: `session-<redacted>`
- prompt: "This is an L1 smoke. Reply with exactly: BIZSIM-L1-OK. Do not read files, call tools, or ask questions."

## Observed in the DSH session log

- `session` event: `agentPreset: "lead"`, cwd `runs/l1-workspace`.
- `system/message`: contains the BizSim Lead persona ("你是 BizSim 的推演主编（Lead）…").
- `request/header`: tool list includes `ask_user_question`, `bash`, `present`,
  `spawn_teammate`, `subagent`, `team_task_*`, `skill`, `read`, `edit`, `grep`,
  `glob`, and others from the Lead composition.
- `assistant/message`: `BIZSIM-L1-OK`.
- `turn/end`: present; the turn completed.

## How to re-read the raw trace

```sh
DSH_HOME="$PWD/runtime/harness-home" \
  node probes/session/session-trace-probe.mjs --session session-<redacted>
```

The probe decodes the native zstd session log and reports event types, preset,
tool names, persona presence, assistant text, and turn completion.

## Limits

- The RPC-only `lead-turn-probe` queued a prompt but did not start a turn without
  a connected Web client; the successful path used the real Web UI.
- `vendor/dsh/native/system/packages/darwin-arm64/bin/system.node` had to be
  built locally (`pnpm --dir vendor/dsh/native/system run build:native`).
- Two vendor client bundles (`ui-sidebar-documentpreview`,
  `ui-sidebar-terminal`) were filled from the same-version global DSH install for
  this local Web smoke; this is a workaround, not a release path.
- The dev home credentials are local and gitignored; no secret is recorded here.

## What this proves

The Lead preset mounts in a real Web session, the model sees the Lead persona and
the expected tool surface, and the turn completes. It does not prove output
quality or business correctness.
