# _backlog — intent and analysis ledger

`_backlog` is **not** the authority and **not** a task queue. It is where a
problem, a design analysis, a defect, or a method is clarified before a change.

## Pools (five, no more)

| Pool | Holds | Lifecycle |
|---|---|---|
| `issues/` | unclear problem, design question, decision proposal | `推敲中` → `已完备` (or `需要人`) → `已结`; `## Change map` is required at `已完备` and may be `pending` while the capability boundary is open |
| `bugs/` | observed defect | `调查中` → `修就绪` → `已落修` → `已修` |
| `research/` | active multi-file research programs; landed evidence/reviews move to `_archive/research/` | living; [research index](research/README.md); candidates are promoted only after review |
| `methods/` | repeatable procedure | living; `issues-to-openspec.md` is the bridge |
| `triggers.md` | observable re-decision condition | active → fired/retired |

Not present by design: `plans/`, `todos/`, `findings/`, `learning/`. A plan is
either an issue, a research note, or an OpenSpec change design. A one-off lesson
belongs in the change's `Delivery Record`, not a separate pool.

## Rules

- **Position is state; filenames are immutable.** `pnpm backlog:move <id> --status <state>` rewrites the header; add `--archive` and repeat `--change <id>` for each landed change to move the card into its pool under `_archive/`.
- **One index.** This README is the only index; do not maintain per-pool
  counters or Next IDs by hand.
- **Fewest changes.** One issue maps to 0, 1, or N OpenSpec changes; default 1.
  Split only at OpenSpec capability/contract, independent-landing, or review/
  approval boundaries; record the reason in the issue's `## Change map`. See
  [methods/issues-to-openspec.md](methods/issues-to-openspec.md).
- **Change map vocabulary.** `pending` means not decided; `0` means no OpenSpec
  change; `1..N` are owned changes; `carried_by` means another card's change
  delivers this card. `毕业门` and `可关闭` are retired from live cards.
- **Graduate, don't promote.** An issue's conclusion is absorbed by a change;
  the issue closes with a `## 落地关联` line. A bug's fix reference points to the
  change that fixed it.
- **No authority.** A card's status or recommendation does not authorize
  implementation. The change and its approval do.
- **Agent default:** read only the card the task names; do not scan the ledger.
- **Intake reports are generated:** a human runs `pnpm backlog:status` to see live
  cards, active triggers, and in-flight changes. Do not hand-maintain an index.

## Archive

`_archive/{issues,bugs,research}/` holds closed issues, fixed bugs, and retired
research. Archived content is history, not current authority. References use the
card stem as an id, so moving a card into its pool does not break them.

Card status is one enum per pool, and `pnpm openspec:check` rejects a value
outside it:

| Pool | States |
|---|---|
| issues | `推敲中` → `已完备` (or `需要人`) → `已结` |
| bugs | `调查中` → `修就绪` → `已落修` → `已修` |
