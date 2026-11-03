# Design

## Context

The cockpit read routes take a `run` query that the client fills with the session
cwd. When that path is a project, `resolveRunForSession` finds its single run;
when it is a case directory, the same rule looks at `<caseDir>/runs` and finds
nothing, which is indistinguishable from "this project has no case yet".

DSH's registry accepts any directory (`create()` requires only an existing
directory and dedupes by canonical path), so the host cannot prevent the state.
The product has to name it.

## Goals / Non-Goals

- Goal: a distinguishable wire code and a panel state that names both the case
  directory and the project to open.
- Goal: the state reaches all three surfaces (Brief, Decision, Process), like the
  existing no-case state.
- Non-goal: rebinding the session automatically. Moving a session's cwd is a host
  operation with its own hazards; telling the user is cheap and reversible.
- Non-goal: changing `no-run`/`not-a-run`.

## Decisions

- **A new code, not a new page.** `run-set-as-workspace` joins the existing family
  (`no-run`, `not-a-run`, `no-final`), so the client's classifier keeps one
  switch and the tests keep one shape.
- **The route decides and the client renders.** Detecting "this is a case
  directory" on the host is one filesystem look; the client would have to infer
  it from a path shape it deliberately does not own.
- **The refusal carries the parent.** The route knows the directory the user
  meant; the panel prints it in a `code` element so it can be copied.
- **Copy avoids the literal `runs/` token.** The client contract forbids the
  bundle from containing a `runs/` path construction (it must never scan a runs
  root). The prose says "the runs folder" instead, which names the same thing
  without tripping a guard that exists for a good reason.

## Alternatives

- *Auto-resolve to the parent.* Rejected: silently rebinding a session to another
  directory changes what the user is looking at, and the trace gate validates the
  binding.
- *Reuse `no-run` with a `hint` field.* Rejected: the client already switches on
  `code`; a new field would need the same branching with a weaker signal.
- *Say nothing and rely on the CLI fix.* Rejected: the UI is where the mistake is
  easiest to make.

## Risks / Trade-offs

- Three panels gain a fourth state; the structural test pins the branch in all
  three so one cannot drift.
- The code is cockpit-internal; a future host-side fix would let it be removed.

## Migration Plan

No data migration. A session on the case directory changes from an empty state to
a named refusal; a bound session is untouched.
