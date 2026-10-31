# Design: workspace-creation

## Context

Placement now discovers a workspace, but creation still writes a case root: setup
materializes one, `init` takes a bare directory, and the cockpit route resolves a
global root. The write path must move with the read path, or every new review
still lands outside the project.

## Goals / Non-Goals

- Goal: one creation contract — an existing workspace, `runs/` inside it, no
  global root.
- Goal: the page cannot create a run without naming (or having) a workspace.
- Non-goal: archive/index placement and the data-card rows (`workspace-lifecycle`,
  `workspace-launch`).
- Non-goal: auto-creating a workspace from the page.

## Decisions

1. **`--create` is the only way setup creates a directory.** A missing workspace
   without it fails with the two-line remedy.
2. **`init` loses its positional run directory** and gains `--workspace`; the
   slug defaults to `YYYYMMDD-HHmm` and collisions are refused, never overwritten.
3. **`runs/.gitignore` (content `*`) and `runs/.bizsim.json` are written at
   first creation only**; both are product-owned, rebuildable, and documented.
4. **The create route validates through the same guard as the CLI** so the page
   cannot reach a path the CLI would refuse.
5. **`createCase` keeps exclusive reservation** (`wx` claim marker) and now
   claims inside the workspace's `runs/`.

## Alternatives

- Keep the positional `init` as an advanced escape hatch: rejected — it is the
  second way to create a run outside a workspace, and tests can create a
  workspace instead.
- Let the page create a missing workspace: rejected — FAQ 16's rule is to
  re-select, not to create an empty project directory on the user's behalf.
- Skip `runs/.gitignore`: rejected — a user project is usually a git repository,
  and a review would otherwise add dozens of untracked files.

## Risks / Trade-offs

- [A user's own `runs/` directory] → the marker plus a qualifying child is what
  makes it ours; otherwise `init` still creates `runs/` but the page lists only
  runs with `state.json`.
- [Slug collisions under concurrency] → the existing atomic claim marker is kept
  and now lives at `<ws>/runs/.new-<slug>.claim`.
- [Legacy callers of `init <dir>`] → an actionable error names `--workspace`.

## Migration Plan

- In-flight legacy cases are untouched; `bsim adopt` moves them.
- The pack digest changes (new behaviour), so a case created under 0.1.x asks for
  `bsim accept-pack` once; `run_schema_version` stays the same.
