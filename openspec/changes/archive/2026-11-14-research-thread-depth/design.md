# Design

## Context

`checkResearchShape` owns the shape of both research shelves. It currently
checks the shelf root, the title page, frontmatter, the banner, the material
frontmatter, and a one-way index relation. It does not inspect a thread's
subdirectories: `materialsOf` only lists root `.md` files, so a nested file is
invisible to the contract. The gate is called from `pnpm openspec:check`, which
runs in the pre-commit fast gate, so a new rule is enforced at the first durable
checkpoint.

The source card is `_backlog/issues/2026-11-14-research-thread-closed-depth.md`.
Its research is `_backlog/_archive/research/2026-11-13-notes-discipline-borrow/`, material
§5.2. The DSH analogue pins the note tree at exactly three segments
(`dsh:scripts/agent-note-tree.ts:67`) because a deeper file would be invisible to
the walk. This change borrows that property, not the location: no `notes/` layer
is added and no directory moves.

## Goals / Non-Goals

Goals:

- Make the thread tree's depth and subdirectories a closed set with a validator.
- Make the shelf index a two-way relation to the directories.
- Keep the existing material, legacy title-page, and asset behavior working.
- Give each new rule a negative test that goes red before the implementation.

Non-goals:

- Do not judge draft content, evidence quality, or the title page's prose.
- Do not add a `notes/` layer, move `_backlog/research`, or change product behavior.
- Do not open the C/A cards from the research (`decision-ledger-supersession`,
  `issue-rejection-state`).
- Do not add a generic `assets/` group until a second real consumer exists.

## Decisions

### 1. The subdirectory set is closed at `candidates/`, `diagrams/`, `ux/`

`candidates/` holds drafts and is not a material. `diagrams/` and `ux/` hold
visual assets. Any other directory is an error: a new group is a deliberate act
that edits both the gate and `_backlog/research/README.md`, the same way DSH
requires a class addition to touch both the source set and the README. A generic
`assets/` is deliberately absent; it would be an open-ended second directory
taxonomy with no current consumer.

### 2. A material is a root `.md`; `candidates/` drafts are not materials

The title page's material table names every root `.md`. A `.md` inside
`diagrams/` or `ux/` is an error: those groups are for visual assets, and a
document belongs at the root. A `.md` inside `candidates/` is a draft: it is
allowed, it carries no frontmatter requirement, and it is not a material. A
directory nested under any thread subdirectory is an error; the thread tree has
exactly one optional level.

### 3. An asset group is flat with at least two non-hidden files

`diagrams/` and `ux/` require at least two non-hidden regular files; a single
file is flattened to the thread root instead. Hidden files (`.DS_Store`,
`.gitkeep`) do not count. `candidates/` has no file-count rule. The rule is
shallow on purpose: it prevents an empty or one-off group, not bad content.

### 4. The index relation is two-way on both shelves

The existing rule ("a thread on disk is named") stays. A new rule rejects a
shelf index row that names a directory the shelf does not contain. The check
applies to the live and archive shelves because both use the same shape. The
legacy three-line title-page fallback remains; the index↔directory relation is
not a title-page content rule and applies to legacy threads too.

### 5. The gate proves shape, not judgment

The gate walks the tree and checks names, counts, and relations. It does not
read a draft, grade a diagram, or decide whether a research conclusion is sound.
That separation matches `openspec/config.yaml`'s admission check: a gate that
judges judgment is the wrong tool.

## Alternatives

### A. Flatten only

Reject every subdirectory; move drafts and assets to the thread root. This is the
simplest tree, but drafts would join the material table and the title page would
have to name throwaway files. It makes the authority list noisier than the
problem it solves.

### B. Closed set (chosen)

Allow `candidates/`, `diagrams/`, and `ux/`; reject everything else. This keeps
the two legitimate groups, makes an unknown directory a red gate, and keeps the
material table limited to the root. The cost is that a new group needs a gate and
README edit; that is the deliberate-act cost DSH accepts for its class set.

### C. Free-form directories plus title-page naming

Allow any subdirectory and require the title page to name it. This is flexible,
but the naming becomes a second authority list, the gate cannot tell a material
from an asset, and an unlisted nested file is exactly the invisible case this
change exists to prevent.

### D. A fourth taxonomy level

Add per-topic folders under a thread. Rejected: capability and seam already
classify behavior and change surface; a second topic taxonomy would need its own
closed set and validator, and the thread's materials are already small enough to
stay flat.

## Risks / Trade-offs

- `candidates/` can accumulate unlisted drafts. Accepted: drafts are not
  evidence, the title page does not claim them, and the alternative is a draft
  file in the authority list.
- The asset count is a floor, not a quality check. Accepted: the gate proves
  shape only; a bad diagram is a review concern.
- A legacy archive index may name a removed thread. The new rule would surface
  it; the fix is to repair the index, not to exempt history. The current 51
  archived threads are checked before landing.
- The tree walk must not follow symlinks or recurse without bound. The
  implementation is one level deep with `Dirent` entries; a symlinked directory
  is not traversed.
- A future group needs two edits (gate + README). That is intended and named in
  the README.

## Migration Plan

No data migration. There are zero nested directories under the 51 archived
threads and the one live thread today, so the new rule is green on the existing
tree. The only behavioral change is that a new nested path fails at
`pnpm openspec:check`. If a legacy index row names a missing thread, repair the
index row in the same change that introduces the rule; do not weaken the rule.
