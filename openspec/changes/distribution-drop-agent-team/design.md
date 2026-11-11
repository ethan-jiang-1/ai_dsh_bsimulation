# Design

## Context

`worker-topology` removed the two team rows from the bundle and moved the Lead
to four fixed subagent tools. The package peer deps, the profile smoke, the
generated manual, the README/guides, and D100 still name the team rows. The
official `agent-team-profile` bundle still conflicts with the pack because it
disables `tool-subagent*`; the refusal remains, but its reason changes.

## Goals / Non-Goals

- Goal: one release surface with no team-row dependency and a smoke that
  rejects a stale team row.
- Goal: keep the official-profile refusal for the tool-face reason.
- Non-goal: remove the one-of-two guard; change PEV/goal; alter the worker
  topology.

## Decisions

- Keep `agentTeamOwnerConflict` and the `doctor`/`setup`/`start` refusals. The
  official profile disables `tool-subagent*`, which the fixed role tools need;
  this is an incompatible ownership, not a duplicate row.
- Remove the peer deps and the `agent-team` keyword; the pack no longer imports
  or inserts those rows.
- The smoke asserts the preset rows plus `bizsim-hitl-answerer` and rejects a
  stale `agent-team`/`tool-agent-team` row.
- The generated manual is regenerated from `checks/release/export-dist.mjs`;
  the README/guides get the same fact.

## Alternatives

- Remove the official-profile refusal: the official profile would disable the
  fixed role tools at runtime and the run would fail later; rejected.
- Keep the team peer deps "for compatibility": the pack no longer uses the
  packages; a false dependency is worse than a removed one; rejected.
- Hand-edit `_dist/安装手册.md` only: the generator would regenerate the stale
  text; rejected.

## Risks / Trade-offs

- A user with the official profile still gets a refusal: intended, with a
  clearer reason.
- Old release artifacts and docs mention team rows: the new release is a
  composition change; the changelog/README names it.

## Migration Plan

The pack's profile layer no longer inserts team rows. A profile that still has
them from an older layer can keep them; the pack does not own them. The
official-profile refusal stays.
