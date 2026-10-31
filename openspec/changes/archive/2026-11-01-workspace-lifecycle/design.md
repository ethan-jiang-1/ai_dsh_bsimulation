# Design: workspace-lifecycle

## Context

The archive already lands at `dirname(case)/.archive`, and `bsim index` already
writes `INDEX.md` into the directory it indexes. Once runs live under
`<workspace>/runs/`, both behaviours are correct by construction; what is wrong is
the text that still says "case root" and calls the run set a "workspace".

## Goals / Non-Goals

- Goal: the authoritative text names the same three things the code does.
- Goal: no behavioural change — the structural move already happened.
- Non-goal: moving the archive somewhere else, adding retention, or touching
  import/export, which take paths as arguments.

## Decisions

1. **Keep the structural behaviour; change the words.** Rewriting the archive to
   a new location would break the audited move for no gain.
2. **`workspace` in these two run-protocol requirements means the run set** and is
   renamed in text only; the requirement names stay, so `docs/spec-trace.md`
   keeps one row each.

## Alternatives

- Rename the requirement headers to "run set ...": rejected — a RENAMED block
  costs capacity and would churn two proof rows for a vocabulary gain the body
  already delivers.

## Risks / Trade-offs

- [Readers still see "workspace" in two headers] → the body states "run set", and
  `docs/CONTEXT.md` defines the terms; a later vocabulary change can rename them
  when it has its own budget.
