# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-216 | `<runs>/.archive` is a symlink | archive moves the case + sidecar outside the run set | `tests/lib/case/case-archive.spec.mjs :: archive refuses a symlinked .archive destination` |
| BUG-217 | import target parent is a symlink | the new case lands outside the named parent | `tests/lib/case/case-export.spec.mjs :: import refuses a symlinked target parent` |
| BUG-218 | restore `--to` names a symlinked workspace | the case moves outside the run set | `tests/lib/case/case-archive.spec.mjs :: restore refuses a symlinked target parent` |
| BUG-219 | archive source is a symlink | the link is archived and the audit row lands in the original case | `tests/lib/case/case-archive.spec.mjs :: archive refuses a symlinked source` |
| BUG-224 | migrate target names a symlinked workspace | the copy lands outside the run set | `tests/cli/commands-errors.e2e.mjs :: migrate-case refuses a symlinked target parent` |
| BUG-225 | the archived case named by restore is a symlink | the link moves into the run set and the restore row lands in the target | `tests/lib/case/case-archive.spec.mjs :: restore refuses a symlinked source` |

## Context

`paths.mjs` already owns containment for paths *inside* a case (`assertContainedPath`,
G17/G18, `rejectSymlinks`). The case *move* commands never used it: each built
`path.join(root, …)` and checked the spelling of the target (`assertRunSetChild`
looks at `basename(dirname(target))`; `assertCaseTarget` looks at pack/home roots
by canonical path, but not at the target's own parent). Five callers, five
symlink escapes.

`runSetDir` (BUG-193) already settled the house stance for a symlinked `runs`:
refuse, name the link and its target, do not accept a second layout.

## Goals / Non-Goals

- Goal: one guard that makes every named component of a case move a real
  directory, applied at the five call sites.
- Non-goal: judging components above the named boundary (an OS alias such as
  `/tmp` → `/private/tmp` on macOS must keep working), canonicalize-and-continue,
  and any case-internal read change.

## Decisions

1. **One guard, built on the existing walker.** `assertRealPath(anchor, target,
   { label, requireDir })` calls `assertContainedPath(anchor, target,
   { rejectSymlinks: true, requireDirectory: requireDir })` and re-throws a
   `GrammarError(RULE.SYMLINK)` whose message names the command's target. The
   G18 walk stays one implementation; `assertContainedPath` gains one option
   (`requireDirectory`) instead of a second walker.
2. **The boundary is the components the argument names.**
   - archive: the case source and `.archive` inside the run set;
   - restore / migrate: the archived source, `<workspace>`, `<workspace>/runs`,
     and the case leaf;
   - import: the target parent and the leaf.
   Components *above* the named root are the environment: a client that reaches
   its workspace through a symlink keeps working.
3. **Refuse, do not canonicalize.** The command reports the path the user typed;
   accepting a second physical layout silently is the defect (same reasoning as
   `runSetDir`). The refusal names the link and its target.
4. **Import may create missing ancestors.** A missing parent is created as real
   directories; only an *existing* symlinked component is refused. Residual: if a
   missing parent sits under an existing link above it, that link is above the
   named boundary and stays out of scope (see Risks).

## Alternatives

- **Canonicalize and print the real path.** The cards allow it, but the product
  would then accept a layout it reports differently from the typed path; `runSetDir`
  already chose refusal, and a refusal is testable without a path-rewrite contract.
- **Walk every ancestor to `/`.** Refuses `/tmp` on macOS — the same input would
  behave differently per OS, violating portable-by-default.
- **One guard per caller.** That per-entry obligation is exactly what produced
  five bugs; the review question (`删掉了哪份事实副本或调用者义务`) has no answer.
- **Reuse `assertRunSetChild` only.** Its subject is the target's name, not its
  location; widening it would make every caller's boundary implicit.

## Risks / Trade-offs

- A restore/migrate target under a workspace that is itself a symlink is now
  refused (the user passes the real project path). This is the same stance
  `runSetDir` takes for a symlinked `runs`, and the message names both paths.
- Import with a missing parent under an existing link above it can still write
  through that link. Named here, not fixed: the link is above the named boundary,
  and any ancestor walk would be OS-dependent.
- The `.archive` non-directory refusal changes an `EEXIST` into a named refusal;
  the case was already safe, only the message improves.
- `purgeCase` is a named non-member: it writes no case data and `rmSync` on a link
  unlinks the entry rather than the target, so the contract here (a move that
  carries the case) does not apply. If purge's audit or `--id` read ever trusts a
  link, that is its own card.

## Migration Plan

none: no stored shape changes; a plain path keeps its behavior.

## Open Questions

none.
