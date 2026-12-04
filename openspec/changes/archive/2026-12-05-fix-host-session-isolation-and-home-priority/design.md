# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-539` | Single run in workspace has `state.session_id` owned by another session | Foreign session resolves `single` fallback and reads/mutates wrong `ANSWERS.json` / egress | `tests/lib/host/host-workspace.spec.mjs :: single-run fallback refuses owned case for foreign session while keeping unowned fallback` |
| `BUG-541` | Both `DSH_HOME` and stale `BSIM_HOME` set in env | `session-log`, `pev`, and `trajectory-diagnose` look under stale `BSIM_HOME` instead of `DSH_HOME` | `tests/lib/evidence/session-log.spec.mjs :: DSH_HOME outranks ambient BSIM_HOME across session lookup, pev gate, and trajectory diagnosis` |

## Context

- Checked rejected: R-007, R-019, R-020, R-022 (deterministic software plane: host session isolation and session-log home resolution).

## Goals / Non-Goals

- Goal: Refuse single-run fallback when the sole run belongs to another `session_id` or has unreadable state; make `DSH_HOME` outrank `BSIM_HOME` across all runtime session/log/path readers.
- Non-Goal: Alter `scripts/bsim/env.mjs::resolveHome`, which tests `BSIM_HOME > DSH_HOME` for standalone CLI setup commands.

## Decisions

- In `resolveRunForSession` (`packages/bizsim-pack/src/host/workspace.mjs`), check `sessionOwnerOf(runs[0])` inside `runs.length === 1`: refuse corrupt state or `owner && owner !== sessionId`, leaving unowned (`owner === null`) single runs working.
- In `configuredHome` (`session-log.mjs`), `checkValidatorEvidence` (`gates/pev.mjs`), `dshHome` (`paths.mjs`), and `diagnoseRun` (`trajectory-diagnose.mjs`), evaluate `DSH_HOME` before `BSIM_HOME`, matching `default-workspace.mjs`, `trace-log.mjs`, and `cockpit/new-case.mjs`.

## Alternatives

- Remove single-run fallback entirely: rejected because fresh H0 sessions on an unowned single-run workspace rely on `allowSingle: true`.
- Change `scripts/bsim/env.mjs` too: rejected because `tests/installation/home-resolution.spec.mjs` intentionally pins `BSIM_HOME` precedence for CLI setup overrides.
- Promote to openspec/rejected/: no (restores existing host session ownership and DSH_HOME-over-BSIM_HOME contracts without adding new forbidden routes)

## Risks / Trade-offs

- Low risk: unowned single-run fallback behaves identically; `BSIM_HOME` still works whenever `DSH_HOME` is unset or whitespace.

## Migration Plan

none
