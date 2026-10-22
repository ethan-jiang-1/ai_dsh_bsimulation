# Design

## Context

`state.mjs` declares `blocked` and `superseded`; `docs/design/50` says they are
reserved. `iteration` is dead. The playbook has no failure route.
`human/FEEDBACK.md` records a disposition but no route. A rerun would leave
current-looking evidence.

## Goals / Non-Goals

Goals: an honest block request; a human block/resume/supersede; a rerun that
archives evidence and returns to the material Basis; a finite feedback route;
failure tables in the playbook.

Non-goals: a second event log, a pause command, agent self-declared block or
supersede, 17 playbooks, or a new state store.

## Decisions

1. **Block request:** `bsim block` writes a `human_decision`/`pending` feedback
   row and a journal entry; it never sets the status. `bsim status` warns on the
   pending text.
2. **Human disposition:** `block_disposition` (`block|resume|supersede`) at any
   non-closed phase. `block` sets `blocked`; `resume` clears to
   `human_review_needed` at `reviewed`, else `draft_by_agent`; `supersede` sets a
   terminal `superseded`.
3. **Blocked/terminal behavior:** while `blocked`, `advance` and every other
   decision type fail; only `block_disposition` is accepted. While `superseded`,
   no advance, decision, or publish is accepted.
4. **Rerun:** `bsim rerun` is allowed at `simulated|reviewed|validated` on v4+.
   It moves `assessment/`, `candidates/`, `pev/`, `panel/`, `work/`, `scenarios/`,
   and `deliverables/` to `history/iter-<old>/`, restores those templates,
   increments `iteration`, returns to `basis`, and clears `basis_digest`,
   `active_candidate`, and `active_decision`. It keeps `input/`, `basis/`, the
   record, and the session pointer. One state writer; no second log.
5. **No pause command:** a pause is a block request or a new run; a third state
   has no consumer.
6. **Feedback route:** `polish|rerun|new_run|new_project|human_decision`; an
   unknown route fails; the template gains the column; a block request uses
   `human_decision`.
7. **Playbook:** one `failed gate → owning artifact → command` table, one
   `H0/H1/H2 option → phase → cost` table, and a rerun route. A failed gate
   should name the owning artifact and next command.
8. **Version:** no run-contract bump; `rerun` checks `run_schema_version >= 4`.

## Alternatives

- **Agent self-declared block:** contradicts `docs/design/50` and makes a control
  state look like a business decision. Rejected.
- **A pause command:** another state with no consumer. Rejected.
- **Rerun in place without an archive:** old evidence looks current. Rejected.
- **A second event log for failures:** the decision row, journal, and
  `logs/checks.md` already exist. Rejected.

## Risks / Trade-offs

- `history/iter-<n>/` grows with each rerun; it is the evidence archive, not a
  second state.
- Restoring a template overwrites only the archived directories; `basis/` and
  `input/` are kept intentionally.
- A blocked run can still be edited by hand; the gate refuses the commands, as
  with every product state.
- A legacy run cannot rerun; starting a new run is the migration.

## Migration Plan

Additive commands apply to current runs. Rerun requires v4+; a legacy run keeps
its old evidence and starts a new run if a material change is needed. No state
rewrite or migration.
