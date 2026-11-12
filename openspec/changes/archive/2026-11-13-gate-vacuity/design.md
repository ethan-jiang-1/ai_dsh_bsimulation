# Design

## Context

`static-shapes` runs `tsc --checkJs` over `productFiles(root)`. When that list is
empty — a checkout with no `packages/bizsim-pack/src`, or a discovery bug — the
function returns `{ ok: true, errors: [] }` before it even resolves the compiler.
`product-files.mjs` documents the choice as intentional ("a gate over an empty
list is vacuously green"), which is the same shape that let
`2026-11-12-doctor-skill-root-missing` pass: a missing `presets/` tree produced an
empty role set, and `emptyRoles.length === 0` was reported as PASS. Doctor was
fixed with an explicit tri-state; the authoring rule behind that fix was never
written down.

## Goals / Non-Goals

**Goals.**

- An empty input to a repository gate is a failure with a message that names what
  was looked for.
- The authoring rule is written where the next gate author reads it.

**Non-Goals.**

- Parsing or linting gate sources for the pattern (the card rejected AST lint).
- Re-fixing doctor, which already has negative tests for a missing `presets/`
  tree, a role without `skills/`, and an empty `skills/`.
- Changing `productFiles`'s filtering: the list is still "whatever exists".

## Decisions

**D1. Empty is an error, and the message names the roots.** `checkStaticShapes`
returns `ok: false` with `static-shapes: no product files under
packages/bizsim-pack/src, packages/bizsim-pack/scripts; an empty input proves
nothing` before resolving `tsc`. Naming the roots makes the failure actionable
and distinguishes "discovery broke" from "compiler broke".

**D2. Tri-state wording, not a boolean.** The rule reads `missing` (root absent),
`empty` (root present, no files), `present`. Only `present` may be green. The
code does not need three branches here — one `files.length === 0` check covers
both non-`present` states — but the README states the three words so a future
gate does not collapse them.

**D3. No AST lint.** A lint that scans `checks/gates/*.mjs` for
`length === 0 → ok` would need to parse control flow to avoid false positives on
legitimate early returns (for example, a gate that returns early on a *missing
optional* input it then reports). The card's default held: a written rule plus
one negative fixture per changed predicate.

**D4. Correct the comment that stated the opposite.** `product-files.mjs` says a
missing dir is not an error and an empty list is vacuously green. After this
change that sentence is false; leaving it would be the exact "named but not read"
drift the previous change exists to stop.

## Alternatives

- **Make `productFiles` throw when a source root is missing.** Rejected: the
  function is a discovery helper, and `checkStaticShapes` can receive an explicit
  `files` list from tests and callers; the error belongs at the predicate, not in
  the walker.
- **Return a warning and stay green.** Rejected: warnings are not read; the
  whole point is that green must mean something.
- **Add the tri-state to every gate now.** Rejected as scope: this change fixes
  the one live instance and writes the rule; a sweep is separate work with its
  own evidence.

## Risks / Trade-offs

- **A legitimate empty tree now reds `pnpm verify`.** Only a checkout without the
  pack, which cannot pass the other gates either; the failure is earlier and
  clearer, not new work.
- **The README rule is prose.** It can be ignored like the last one. Mitigation:
  it sits next to the existing "a gate must be able to go red" sentence, and each
  changed predicate in this change ships the fixture.

## Migration Plan

No data migration. Sequence: red fixture, predicate change, comment and README,
`pnpm verify:fast`; archive with `--skip-specs`.
