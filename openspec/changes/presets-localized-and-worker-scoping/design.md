# Design: presets-localized-and-worker-scoping

## Context

In `vendor/dsh`, the built-in presets (`standard`, `ptc`, `minimal`, `cordis`) claim `order: 1..4`, and DSH renders user/plugin preset `name` and `description` verbatim without translation lookups. Having BizSim's `lead`, `analyst`, `critic`, `panelist`, and `validator` declare `order: 1..5` caused them to interleave directly between DSH built-in presets, while Chinese-only descriptions full of internal PEV/workflow jargon (`lens`, `kill criteria`, `PLAN`, `hooks`, `VALIDATE`, `PEV`, `verdict`, `work 文件`) confused users in both English and Chinese sessions.

## Goals / Non-Goals

- Prevent ordering collision between BizSim presets and DSH built-in presets (`1..4`): put `lead` first (`order: 0`) and group the four internal workers after built-ins (`order: 91..94`).
- Give every preset a concise bilingual (`EN / 中文`) user-facing `description` with explicit internal-subagent framing on `analyst`/`critic`/`panelist`/`validator` and zero internal workflow jargon.
- Keep `snapshots/surface/assembled.json` synchronized via `checks/release/profile-smoke.mjs --record-surface`.
- Non-Goal: modifying `vendor/dsh` to introduce a `hidden` preset flag or per-locale preset description maps.

## Decisions

- `lead` uses `order: 0`; `analyst: 91`, `critic: 92`, `panelist: 93`, `validator: 94`.
- All five `description` fields use the format `<English summary> / <中文摘要>`, with the four worker presets beginning `Internal subagent (spawned by BizSim Lead) ... / 内部子代理（由 Lead 调度）：...`.

## Alternatives

- Requesting a `hidden` property on `AgentPreset` inside `vendor/dsh`: rejected under repository rules (`vendor/dsh` is read-only) and out of scope for pack delivery.

## Risks / Trade-offs

- Workers remain visible at the bottom of the Composer preset menu because DSH's `AgentPreset` has no `hidden` property; framing them clearly and ordering them at `91..94` prevents accidental selection and keeps them cleanly grouped until host support exists.
