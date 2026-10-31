# Design: workspace-placement

## Context

The product currently resolves a case root (`--data`, `BSIM_CASES`, the setup
record, `<home>/../BizSim/cases`) and treats each case directory as its own
world. The user's artifact therefore lands outside the project it describes, and
`bsim setup` creates a data directory the product then has to protect. The host
already separates the immutable session project (`header.cwd`, the sandbox write
root) from the effective working directory, so placement can move without a new
runtime.

## Goals / Non-Goals

- Goal: one directory contract — workspace, run set, run bundle — used by every
  read path.
- Goal: legacy roots stay readable; nothing moves automatically.
- Non-goal: creation flags (`init --workspace`, `setup --create`) and the
  lifecycle commands; they land in the next two changes.
- Non-goal: changing `state.json`, the run schema, or any gate.

## Decisions

1. **A workspace is "a directory whose `runs/` qualifies"**, where qualifying
   means `.bizsim.json` exists or one direct child holds `state.json`. A bare
   directory is never guessed.
2. **One resolver, one classifier.** `qualifiesAsRunSet`, `qualifiesAsWorkspace`,
   and `resolveTarget` live in `scripts/bsim/workspace.mjs`; every command calls
   them. Classification order is run → run set → workspace, so a legacy run set
   that happens to contain `runs/` is not mistaken for a workspace.
3. **The setup record keeps schema 2** and gains an optional `workspace {path}`;
   `casesRoot` becomes optional on read. No format migration.
4. **Removed requirements are REMOVED, not rewritten under the old name.** The
   case-root requirements describe a directory that no longer exists; the delta
   removes two and adds two, which keeps the A/M count at four.
5. **`adopt` is a relocation of entry, not a new lifecycle command family**: it
   copies by default, keeps the basename, records `migrated_from` in
   `logs/migration.json`, and never edits `state.json` or `RUN_RECORD.md`.

## Alternatives

- Keep the old case-root requirement text and edit only its body: rejected — a
  requirement named "Setup defaults the case root" that specifies a workspace is
  the exact drift this repository gates against.
- Rename via RENAMED blocks: rejected — each rename costs an R block and the
  change would exceed the six-block ceiling.
- Map `--data` to `--workspace`: rejected — `--data` means "put cases here" and
  `--workspace` means "the project is here"; the mapping would invent a
  parent-directory lie. It fails with an actionable message instead.
- Move legacy cases automatically: rejected — the product does not relocate user
  data without a command.

## Risks / Trade-offs

- [An explicit path that is neither run set nor workspace] → we treat a bare
  existing directory as a workspace only when a command may create `runs/`;
  read-only commands report an empty workspace rather than erroring.
- [Nested workspaces] → nearest ancestor wins; the error path prints the hit.
- [`BSIM_CASES` users lose the default] → the variable stays readable in 0.2.x;
  the removal is deferred to 0.3.0.

## Migration Plan

- New setups record `workspace`; old records keep `casesRoot` and keep working
  for reads.
- `bsim adopt <case> --workspace W` is the only move; the manual documents it in
  the same release.
- In-flight runs are untouched: paths under `<workspace>/runs/` match the old
  `<root>/case-*` shape, so the repository's own `runs/` needs no migration.
