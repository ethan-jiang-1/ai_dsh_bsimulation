# Design

## Context

`assertWorkspace` is the single write guard for `bsim init`, `createCase`, and
the cockpit settings route. It already refuses a run set and DSH-owned roots.
The observed defect shows the guard is incomplete: a run bundle carries
`state.json` at its root, and the filesystem root is a directory like any other.
`workspaceOfInput` (the read classifier) already distinguishes `kind: 'run'`, so
the write guard is the only place missing the rule.

## Goals / Non-Goals

- Goal: a run bundle and the filesystem root are refused before any write.
- Goal: the error names the parent project for a run bundle, so the user can fix
  the input.
- Goal: one guard, all three write entries; no new route or CLI check.
- Non-goal: rejecting `/tmp` or other user-chosen directories; D67 allows a
  workspace under the OS home.
- Non-goal: changing the run-set refusal or the pack/home checks.

## Decisions

1. **Reject a run bundle by its root `state.json`.** That is the same detector
   the read model uses (`isRunDir`); checking `existsSync(<target>/state.json)`
   keeps the guard dependency-light and consistent with the case definition.
2. **Reject the filesystem root before the pack/home checks.** `path.dirname(x)
   === x` is the portable root test; it does not depend on a platform-specific
   list.
3. **Name the parent project in the run-bundle error.** The actionable fix is
   to pass the project directory, not the case. This mirrors the run-set error
   that names the parent.
4. **Keep the guard shared.** `bsim init`, `createCase`, and the settings route
   already call it; adding checks in each caller would drift.

## Alternatives

- **Reject anything with `runs/` or `state.json` by `qualifiesAsWorkspace`**:
  would reject a fresh empty project (a supported entry) and is too strict.
- **A second check in the settings route only**: leaves nested `bsim init` and
  `createCase` broken, and duplicates the rule.
- **Reject all of `os.tmpdir()`**: a user can legitimately keep a project under a
  temp directory; the root/run-bundle rule is the actual boundary. The separate
  non-project root question is not in this defect.

## Risks / Trade-offs

- **A user points at a run bundle intentionally** (e.g., to inspect it): the
  read commands still accept a run path; only write commands refuse it. The
  error names the parent so the user can choose the project.
- **A directory has a stray `state.json`**: it is treated as a run bundle and
  refused. The read classifier uses the same rule; a stray state file is already
  a run-shaped directory, not a project.
- **Windows root**: `path.dirname('C:\\') === 'C:\\'`; portable.

## Migration Plan

- No data migration. Existing legitimate projects are unchanged.
- A nested case created by the old behavior is not rewritten or deleted; the
  guard only prevents new writes. If one exists, the user can move it or open it
  as a run bundle.
