# Design

## Context

`workspaceOfInput` (read paths) and `assertWorkspace` (write paths) both answer
"may this directory be a workspace", with different checks. `assertWorkspace`
predates the read fix and only guards existence and protected roots. The read fix
therefore made the product inconsistent with itself: reads refuse a run set,
writes accept it and create a nested run set.

## Goals / Non-Goals

- Goal: one predicate (`refuseRunSet`) used by both entry kinds.
- Goal: the write entries fail before their first write.
- Non-goal: normalising a run set to its parent. Refusing is the contract; the
  parent is one argument away and guessing hides the typo.
- Non-goal: changing which directories count as a run set.

## Decisions

- **The predicate is a function, not a second copy of the condition.** Both
  callers pass the resolved path and the string the user typed, so the message
  names the caller's spelling while the comparison uses the canonical path.
- **`assertWorkspace` keeps its return value.** It answers the canonical
  directory (write paths need that); the new refusal only changes the failure
  case, so existing callers and tests keep their contract.
- **The host route inherits it, not re-implements it.** `new-case.mjs` already
  calls `assertWorkspace`; a refusal there becomes the route's existing error
  shape rather than a new code path.

## Alternatives

- *Add the check only to `init`.* Rejected: `setup`, `adopt` and the host route
  have the same hole, and the shared guard is where they already meet.
- *Make `assertWorkspace` call `workspaceOfInput`.* Rejected: they differ in
  what they return (canonical directory vs `{workspace, runSet}`) and in whether
  they know the pack/home roots. Sharing the predicate is the narrow join.

## Risks / Trade-offs

- A user who deliberately wants a run set nested inside another now gets an
  error. That composition was never supported and produced data no command lists.
- `new-case` changes its refusal taxonomy for this input; its route tests cover
  the refusal shape.

## Migration Plan

No data migration. Existing nested run sets (if any) are left alone; they are
invisible to `list` today and stay that way until someone moves them.
