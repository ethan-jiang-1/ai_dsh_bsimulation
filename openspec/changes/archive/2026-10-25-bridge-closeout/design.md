# Design

## Context

`openspec archive` moves `openspec/changes/<id>` to `openspec/changes/archive/YYYY-MM-DD-<id>`. The card gate resolves that form with `name.endsWith('-'+id)`, but `backlog:move` checks only exact `<id>` paths. A card can therefore pass `pnpm openspec:check` and fail its documented close. The same writer also replaces the first `- change:` line unconditionally, so a card with three changes loses its first link when the third is closed. `BUG-003` records both defects. This change fixes the close path before the state model changes in `bridge-contract`.

## Goals / Non-Goals

- Goal: one change resolver for the gate and the mover, with a negative test for a dated archive.
- Goal: a multi-change card can be linked and closed without losing or duplicating lines.
- Goal: archiving a card cannot silently overwrite an existing file.
- Goal: the archive step runs the repository gate and the index update, so the most irreversible action cannot bypass them.
- Non-goal: changing `毕业门`, `change_count`, `carried_by`, or the card state model; that is `bridge-contract`.
- Non-goal: changing the archive index format or envelope counts; that is `bridge-governance`.
- Non-goal: changing product `bsim` behavior or any archived proposal.

## Decisions

1. **One resolver, not two suffix checks.** Add `resolveChange(root, id)` to `checks/gates/lib.mjs` and use it from both the gate and the mover. It returns `{ path, archived, name }` or `null`; `archived` is true for a dated directory. The gate keeps its current behavior, now through the shared function. This removes the exact/suffix split that produced the bug.
2. **Update by identity, not by line position.** Parse the `## 落地关联` section, split its `- change:` bullets, and update the bullet whose id resolves to the requested change; append a new bullet when none exists. The writer preserves order and all unrelated bullets. `--change` accepts repetition or a comma list, so a three-change card can be linked in one command.
3. **Status reflects location.** A change in `openspec/changes/<id>` is `proposed`; an archived change is `archived` with its date. The mover never writes `archived` before the archive exists. The text remains `- change: \`<id>\` (<status> <date>)`.
4. **Archiving is fail-closed.** If the target card already exists in `_backlog/_archive/<pool>/`, throw with both paths. `fs.renameSync` is not allowed to overwrite a prior card.
5. **The wrapper owns the sequence.** `checks/openspec/archive-change.mjs` runs `checkOpenSpec`, `openspec archive` with `--skip-specs` when requested, `renderArchiveIndex`, and an optional card link. It does not close a multi-change card automatically; `--close` is required and is rejected while any named change is still missing. Raw `openspec archive` stays documented as the escape hatch.
6. **No new state.** The wrapper reads the card's existing `changes` list; it does not introduce a second close registry or a stored change state.

## Alternatives

- **Teach `move` the suffix regex only.** Rejected: the gate and mover would still have two implementations, and the next resolver change would drift again.
- **Append every `--change` as a new bullet.** Rejected: repeated close commands would duplicate links, and the card would accumulate contradictory dates for the same change.
- **Auto-close a card when its last change archives.** Rejected for now: a card can be carried by another card's change (`bridge-contract`), and the wrapper cannot know that relation yet. Requiring `--close` keeps the transition human and explicit.
- **Keep raw `openspec archive` in Step 5 and just document the dated name.** Rejected: the delivery record and shape checks are not part of `openspec validate`; the wrapper is the only place that can guarantee the gate runs before the irreversible step.

## Risks / Trade-offs

- **A comma in a change id.** Change ids are kebab-case and cannot contain commas; the parser splits on comma only when no backticked list is present, matching the existing `tokens` behavior.
- **A card with a hand-edited `落地关联` body.** The writer only replaces matching `- change:` bullets; other prose is preserved. A malformed bullet is left untouched and remains visible.
- **The wrapper calls the local `openspec` CLI.** It uses the same pinned `node_modules/.bin/openspec` as the gate; a missing CLI fails before archiving.
- **A card with no `changes` list but a `carried_by`.** The wrapper links the change but does not close; `bridge-contract` adds the formal carried relation.

## Migration Plan

1. Add the failing `backlog-move` tests and the temp-root wrapper test; confirm red.
2. Implement `resolveChange`, the multi-link writer, the overwrite guard, and the wrapper.
3. Update method Step 5 and the `move` usage examples.
4. Run `pnpm test`, `pnpm verify`, `pnpm openspec:check`; archive this change with `--skip-specs`; close `BUG-003` after the fix lands.
