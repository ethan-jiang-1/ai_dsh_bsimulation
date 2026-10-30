# Archive

Closed issues, fixed bugs, and retired research. History, not current authority.

| Dir | Holds |
|---|---|
| `issues/` | issues that graduated into a change or were settled |
| `bugs/` | defects whose fix criteria were met |
| `research/` | analyses whose last consumer closed; [research index](research/README.md) |

Move a card with `git mv` (or `mv` for an untracked card) into the directory that
matches its pool. Do not rewrite an archived card to make a past decision look
better; add a new card that references it.

References use the card's **stem** as its id (`2026-10-22-close-path-impossible`),
not a path, so the move does not break them. Cards archived before this layout
lived in the flat `_archive/` root; a historical note may still name that path.
