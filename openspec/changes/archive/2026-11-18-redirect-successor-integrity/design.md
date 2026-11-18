# Design

## Context

`checkSurface` already parses the contract's `## Groups` table (for `groupErrors`) and the
redirect ledger. `redirectTargetErrors` then validates a target's *kind* only: a directory
for a directory row, a file for a file row, plus a `pnpm <script>` that exists for a
renamed file. Two gaps follow: a face root is "a directory", and `pnpm test` is "a script".

## Goals / Non-Goals

- Goal: the target is the product the retired path became, as far as the tree can say:
  a declared group for a directory row, a script that runs the target for a renamed file.
- Goal: keep the kind checks, the `retired|replaced` note requirement, the existence
  requirement, and the same-basename rule.
- Non-goal: change the ledger's rows, the retired-prefix list, or the frozen scan.

## Decisions

1. **Directory rows land on a declared group.** The groups come from the contract's
   `## Groups` table (already parsed); a target is valid when it equals a group path or is
   under one. `tools/` is a face root, not a group; `tools/dev/` is. This is the tree's own
   declaration of "where a face's products live", so the gate does not invent a second map.
2. **Renamed file rows name a script that runs the target.** Read the script's command
   from `package.json`, take its `node <entry>` commands, and walk static relative
   imports (`from '…'`, `import('…')`) to a closure; the target must be in it. `pnpm test`
   runs a dynamic runner and does not statically reach the successor, so it fails; the
   real `openspec:check` reaches `checks/gates/archive-status.mjs` through
   `checks/verify/openspec.mjs` → `checks/gates/openspec.mjs`, so it passes.
3. **Fail closed on an unreadable script entry.** A missing file or unparsable command
   leaves the closure empty, which fails the row; the error names the script and target.
4. **The fixture moves onto declared groups.** Its synthetic `moved/…` directory targets
   become `probes/e2e/moved_…` (a declared group in the fixture), so the baseline stays
   green; the renamed-row fixture adds the three files the closure needs.

## Alternatives

- **Hard-code the expected successor per row.** Rejected: a second map beside the ledger
  would drift, and the row already says its target.
- **Require the target path in the script's command string.** Rejected: the real
  `openspec:check` command names `checks/verify/openspec.mjs`, not the target.
- **Skip the script check and rely on the note's prose.** Rejected: that is the current
  hole.

## Risks / Trade-offs

- The closure is static: a script that loads the target only through a dynamic path or a
  spawned process would be reported as wrong. The rows are few and the successor is
  normally a static import; a false positive is a deliberate row edit, not a silent pass.
- A directory row targeting a time-stamped subdirectory of a group is accepted (under a
  group); narrowing to exact group paths would reject legitimate deeper placements.
- The fixture grows by a few files; each new test still mutates one fact.

## Migration Plan

No migration. Land the two regressions red, thread the groups through
`redirectErrors`, add the closure check, update the fixture, run the checks lane, and
archive with the cards.
