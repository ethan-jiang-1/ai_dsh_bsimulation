# Design

## Context

Two case-write paths disagree about when they touch the workspace.

- `bsim init` (`commands/lifecycle.mjs`) validates the workspace and BP, then
  creates `runs/`, writes `.gitignore` and `.bizsim.json`, and only then checks
  the slug. `initRun` already stages the bundle and renames once, so the run
  directory itself is atomic; the residue is the run *set* around it.
- `bsim adopt` (`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`) copies
  `fs.cpSync(source, target)` straight
  into `runs/case-<name>` and verifies by counting files. A count mismatch
  removes the target; a throw or a killed process leaves whatever was copied.
- The cockpit route (`src/cockpit/new-case.mjs`) already has a claim marker,
  staging for the BP, and ownership-safe cleanup. It duplicates the slug
  pattern, the run-type list, and the `runs/` + `.gitignore` preparation.

`src/lib/init.mjs` remains the run initializer: it validates inputs, stages the
bundle, and renames. This change is about what happens before and around it.

## Goals / Non-Goals

**Goals:**

- a rejected `bsim init` (invalid slug, missing BP, unsupported run type, or an
  occupied target) creates no run-set file and changes no existing file;
- a failed `bsim adopt` (copy throw or verification mismatch) leaves no
  `case-*`, no staging residue, and an unchanged source;
- the slug pattern/default, run-type validation, and `runs/` + `.gitignore`
  preparation have one home used by `init`, `adopt`, and the cockpit route;
- a valid create/adopt produces the same bundle as before.

**Non-Goals:**

- merging the cockpit claim protocol with init's atomic rename;
- changing the `.bizsim.json` marker format or making `adopt`/the route write it;
- a run-schema/version bump, a second state writer, or any change to
  `state.json`;
- rolling back an empty run set when `initRun` fails after input validation
  (that is a failed initialization, not a rejected invocation; it leaves no
  case).

## Decisions

### D1 — validate every input before the first write

`bsim init` order: `assertWorkspace` → BP exists/is a file → run type → slug →
target-not-occupied → `ensureRunsDir` → marker → `initRun`. The slug is checked
before `ensureRunsDir`, not after it. `initRun` keeps its own validation and
`isDirEmpty` check as the last line of defence.

### D2 — one module for case-input rules

New `case-create.mjs` under `packages/bizsim-pack/src/lib/` exports:

- `CASE_SLUG` / `assertCaseSlug(slug)` / `defaultCaseSlug(now)`;
- `assertRunType(runType)`, importing the canonical `RUN_TYPES` from
  `state.mjs` (no second list);
- `ensureRunsDir(workspace)` — `runs/` plus the one-shot `*` `.gitignore`.

`writeRunSetMarker(runs)` also lives here but is called only by `init`: a run
set is identified by the marker **or** a real case child, and only `init`
creates a run set before a case exists. The cockpit and `adopt` therefore keep
their previous marker behaviour (none) while sharing the rest.

### D3 — adopt copies through staging

New `case-adopt.mjs` under `packages/bizsim-pack/src/lib/` exports
`copyCaseInto(source, target, deps = {})`:

1. `mkdtemp` a hidden staging directory next to the target (same filesystem);
2. copy into staging with the existing exclude filter;
3. compare file/byte counts; mismatch throws;
4. write `logs/migration.json` **inside staging**;
5. rename staging → target (one visible transition);
6. on any throw, remove staging and rethrow; the target is never touched.

`deps.cp` and `deps.rename` are injectable so a test can force a copy failure
without relying on permissions or platform behaviour. `--move` removes the
source only after step 5 succeeds.

### D4 — share the rules, not the concurrency protocol

The cockpit keeps its claim marker and cleanup; its claim is a route concern
(two concurrent requests). `init` keeps `initRun`'s stage-and-rename; `adopt`
gets its own staging. Unifying these into one `createCase` would change
concurrency behaviour with no additional observable guarantee in this change.

## Alternatives

- **Reorder only.** Fixes the reported residue but leaves `adopt` non-atomic and
  the three copies of the slug/run-type rules in place. Rejected: it fixes the
  symptom while keeping the premise.
- **Full `createCase` merge (claim + staging + rename in one function).**
  Rejected for now: it reworks the route's concurrency protocol and the CLI's
  atomic rename in one diff, which is more risk than the contract requires.
  Revisit if a third write path appears.
- **Rollback the run set when `initRun` fails.** Rejected: the staging rename
  already guarantees no partial case; an empty run set is a legal workspace
  state, and rollback would add a delete path with more failure modes than it
  removes.
- **Test `adopt` failure with a permission-denied file.** Rejected: not portable
  (Windows, root, filesystem-dependent). The injectable `cp` seam tests the same
  cleanup path deterministically.

## Risks / Trade-offs

- **Concurrency.** `initRun` still relies on `rename`; two concurrent inits of
  one slug have one winner and the loser's staging is removed by `initRun`.
  Add a concurrent test; if it flakes, stop and fall back to the reorder-only
  scope for this change.
- **Staging on the same filesystem.** `mkdtemp` under `runs/` keeps `rename`
  atomic. A full disk can still fail; the catch removes staging.
- **New shared module imported by the cockpit.** Keep it dependency-light and
  avoid a cycle: `case-create.mjs` imports `state.mjs` and `paths.mjs` only.
- **Marker behaviour is intentionally asymmetric.** A reader must not assume
  every `runs/` has `.bizsim.json`; `qualifiesAsRunSet` already accepts a real
  case child. Document the asymmetry in the module comment.

## Migration Plan

No schema or data migration. Existing cases are untouched; a valid `init` or
`adopt` produces the same bundle. No version bump; the release flow owns that.
