# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-208 | setup records `profileMode: shared` + `workspaceConfined: false` | doctor says nothing about mode or confinement | `tests/cli/doctor-checks.e2e.mjs` :: `doctor names the profile mode and warns when a shared profile is unconfined` |

## Context

`setup.json` records both fields (validated by `lib/setup-record.mjs`) and
`setup` writes them; the guide names them as doctor checks. `doctor` never reads
them, so the promise is unfulfilled and a risky deployment looks clean.

## Goals / Non-Goals

Goals: a `mode` check naming the recorded mode; a `confinement` check that warns
on shared + unconfined; both visible in `--json`.

Non-goals: new flags, changing the existing ids, or changing the exit code.

## Decisions

1. **Mode is informational.** `mode` is `ok: true` and names the recorded value
   (or `dedicated (not recorded)`), because the mode itself is a choice, not a
   fault.
2. **Confinement warns.** Shared + unconfined is `ok: false, level: 'warning'`,
   matching the guide's "a shared profile without confinement is a WARN"; a
   dedicated profile passes, and an absent record passes with a note.
3. **No new data plumbing.** Both read the already-parsed setup record.

## Alternatives

- **Fix the guide instead** (lost): the confinement warning is a real safety
  property the product can check; removing the promise loses a guard.
- **Make shared mode an error** (lost): shared profiles are supported; only the
  missing confinement is risky.

## Risks / Trade-offs

- Two more checks appear in `--json`; consumers that assert an exact list must
  extend it (the new e2e test is such a consumer and is the intended contract).

## Migration Plan

No migration.
