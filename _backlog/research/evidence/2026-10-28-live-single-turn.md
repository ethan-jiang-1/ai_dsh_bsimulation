# Evidence: one real model turn (2026-10-28)

> Read when: you need to know what a live page turn actually wrote, not what a
> keyless test proves. This is a controlled observation, not a gate.

## What ran

- Command: `node probes/e2e/session.mjs --dsh-home runtime/harness-home
  --port 3145 --cdp-port 9225 --preset-id lead --prompt "Do not call any
  tools. Reply with exactly: BIZSIM-LIVE-OK" --expect BIZSIM-LIVE-OK`.
- Home: `runtime/harness-home` (isolated dev home; the global `~/.dsh` was not
  touched). Port 3145, never 3080.
- Session: `session-71c193a9-2cdf-4f10-8d2f-df0bf12a5757`.
- cwd: `<repo>/runs/case-haitai-lead` (the page's
  remembered workspace; the new case `runtime/BizSim/cases/live-20261028` was
  not in the picker, which is the documented "choose workspace" step in 66).
- Log:
  `runtime/harness-home/sessions/--Users-bowhead-ai_dsh_bsimulation-runs-case-haitai-lead--/session-71c193a9-2cdf-4f10-8d2f-df0bf12a5757/session.v4.jsonl.zstd`
- Report: `runtime/e2e/report.json` (ok: false, but the turn completed);
  failure report `runtime/e2e/failures/2026-10-28T03-16-18-654Z.json`.

## What the log says

- `session` event: `agentPreset: "standard"` (the creation default).
- `agent-preset/selected` at seq 4: `{ agentPreset: "lead" }` (the seat switch).
- `system/message` contains `你是 BizSim 的推演主编（Lead）` — the Lead persona
  actually ran.
- `request/header` carries the Lead tool face (`ask_user_question`, `present`,
  `spawn_teammate`, `skill`, `team_task_*`).
- One turn, 26 events, 0 tool errors, `lastAssistant: "BIZSIM-LIVE-OK"`.

## Why the probe still exited non-zero

The probe compares `summary.agentPreset` with `--preset-id`. Our adapter read
only the `session` header (`standard`), so the probe reported `preset mismatch:
page seat BizSim Lead, session standard` even though the Lead persona and tool
face ran.

This is a real provenance defect: `bsim check --gate trace` requires
`agentPreset === 'lead'`, so a legitimate page-created Lead session would fail
the trace gate while the model actually ran the Lead composition. Fixed by
`session-effective-preset`: the summary reads the last
`agent-preset/selected` event and falls back to the header.

## What this does not prove

- Not a full case run: one turn, no H0/Basis/FINAL, no publish.
- The workspace picker did not list the freshly created case; registering it is
  a human step (66).
- The model answered the prompt exactly; that is a provider sanity check, not a
  quality claim.
