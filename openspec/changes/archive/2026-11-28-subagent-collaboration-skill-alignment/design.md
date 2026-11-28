# Design

## Context

In DSH child presets (`analyst`, `critic`, `panelist`, `validator`), children intentionally have neither `send_message` nor `bash` shell access; only the Lead mounts `send_message`, `list_agents`, and `bash`, and DSH automatically wakes the parent Lead when a background child settles (`subagent-settled`).

## Goals / Non-Goals

- **Goals**:
  - Make `send_message` one-way semantics explicit in `simulate/SKILL.md` and `reference/OPERATIONS.md`.
  - Forbid `bash sleep` polling loops while awaiting subagents.
  - Clarify that children lack shell access so Lead executes `bsim calc` / `bsim check` and delegates `VALIDATE.md` format fixes back to `validator`.
- **Non-Goals**:
  - Granting shell, `send_message`, `ask_user_question`, or `present` to worker presets, or touching `packages/bizsim-pack/src/`.

## Decisions

1. **Pure skill/runbook alignment (`--no-spec`)**: Keep zero edits under `packages/bizsim-pack/src/` and stay concise so `lead.patchBytes` and `totals.skillCatalogBytes` budgets stay strictly green.

## Alternatives

- Opening read-only shell or adding a custom calc tool to `analyst`/`validator`: deferred/rejected as unnecessary broadening of child preset isolation surfaces when concise instructions eliminate the wasted turns safely.

## Risks / Trade-offs

- Keeping added copy concise preserves L0 token budgets across all presets.

## Migration Plan

- Updated instructions ship inside the pack bundle (`presets/` + `scaffold/`).
