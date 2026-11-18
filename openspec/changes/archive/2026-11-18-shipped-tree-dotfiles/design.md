# Design

## Context

Both scanners took the same shortcut: `fs.globSync(pattern)` over `package.json#files`.
Node's glob defaults to `dot: false`, so `src/.<probe>.mjs` and `presets/.<hidden>/SKILL.md`
are packed but never enumerated. The identity then describes a tree that is not the
artifact, and the terms gate scans a tree that is not the model-visible one.

Measured: `pnpm pack --dry-run` lists the dotfile (162 files, dotfile shipped), while
`packIdentity` before/after adding it is identical; a dot-directory skill's retired word
is not reported.

## Goals / Non-Goals

- Goal: both enumerators see exactly the files `pnpm pack` ships, dot entries included.
- Goal: keep the manifest's order and `!`/re-include semantics, and the digest split.
- Non-goal: change `files`, the terms register, or the artifacts' content.
- Non-goal: follow symlinks (`pnpm pack` does not ship a symlink; measured in Round 37).

## Decisions

1. **Walk once, match per entry.** `walkPack(root)` collects regular files (skipping
   `node_modules`, `.git`, and symlinks) as posix-relative paths; each manifest entry is
   compiled to a regex and applied in order (`!` removes, a later entry re-includes).
   The walk is the one place dot-ness is decided — there is no option to forget.
2. **A small, explicit glob matcher.** `**` → `.*` (or `(?:.*/)?` before a slash), `*` →
   `[^/]*`, `?` → `[^/]`, everything else escaped. The manifest uses only these forms;
   a future pattern with braces or character classes would be a deliberate follow-up,
   and the gate that compares the artifact's list (BUG-106/107) would catch a mismatch.
3. **The same shape in both layers.** `pack-id.mjs` (pack source) and `checks/terms.mjs`
   (checks) cannot share code across the package boundary, so each carries the walker and
   matcher with the same semantics and the same comment; the delta and the cards state the
   rule once.
4. **No symlink following.** `lstat`/`Dirent.isSymbolicLink` skip symlinks: the artifact
   does not ship them (Round 37 H11), so a symlink must not move a digest.

## Alternatives

- **`fs.globSync(pattern, { dot: true })`.** Rejected: the pinned `@types/node` declares
  no options overload (a `static-shapes` failure), and relying on a runtime option the
  types do not describe is a hidden dependency.
- **Patch `@types/node`.** Rejected: a dependency bump for one call site.
- **Enumerate via `pnpm pack`.** Rejected: `packIdentity` runs inside an installed pack
  with no packager and no tarball.

## Risks / Trade-offs

- A pattern the matcher does not understand would enumerate less than npm; the artifact
  gate's declared-surface check (BUG-106/107) compares the packed list, so a mismatch
  surfaces as a red gate rather than a silent identity drift.
- Walking the pack per `packIdentity` call is O(files); the pack is ~200 files and the
  digest already reads every shipped byte.
- A dot directory that `files` does not cover stays invisible in both, which is correct.

## Migration Plan

No migration. Land the two regressions red, replace the enumerators, re-cut the artifact
(pack-id ships), run the spec/checks lanes, and archive with the cards.
