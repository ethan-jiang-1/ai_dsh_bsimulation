# _backlog — intent and analysis ledger

`_backlog` is **not** the authority and **not** a task queue. It is where a
problem, a design analysis, a defect, or a method is clarified before a change.

## Pools (five, no more)

| Pool | Holds | Lifecycle |
|---|---|---|
| `issues/` | unclear problem, design question, decision proposal | `推敲中` → `已完备` (or `需要人`) → `已结`; `## Change map` is required at `已完备` and may be `pending` while the capability boundary is open |
| `bugs/` | observed defect | `调查中` → `修就绪` → `已落修` → `已修` |
| `research/` | active research threads: one `<slug>/` dir with a title-page `README.md` (问题 / 消费者 / 产出的卡 / 材料); a thread whose last consumer leaves moves whole to `_archive/research/` | living; [research index](research/README.md) is one row per thread |
| `methods/` | repeatable procedure | living; `issues-to-openspec.md` is the bridge |
| `triggers.md` | observable re-decision condition | active → fired/retired |

Not present by design: `plans/`, `todos/`, `findings/`, `learning/`. A plan is
either an issue, a research note, or an OpenSpec change design. A one-off lesson
belongs in the change's `Delivery Record`, not a separate pool.

## Rules

- **Position is state; filenames are immutable.** `pnpm backlog:move <id> --status <state>` rewrites the header; add `--archive` and repeat `--change <id>` for each landed change to move the card into its pool under `_archive/`.
- **Research shelves are gated.** `pnpm openspec:check` (and so `pnpm verify`) checks both
  `research/` and `_archive/research/` for the thread shape: shelf root holds only `README.md`,
  every thread has a title page with the three `> 问题：` / `> 消费者：` / `> 产出的卡：` lines,
  the shelf index names every thread, and each title page names every root-level `.md` material.
  `checks/gates/research.mjs` owns the rules; `candidates/` and binary assets are not materials.
- **One index per shelf, not counters.** Card indexes are generated, never
  hand-maintained. `research/` keeps one hand-written row per thread (名头 / 问题 /
  消费者 / 材料) because consumer attribution is not derivable from the files; it lists
  threads, not files, and carries no counters or IDs.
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

Research archives whole: `git mv research/<slug>/ _archive/research/<slug>/`, the
title page gains `> 归档：YYYY-MM-DD`, and one row is added to
[`_archive/research/README.md`](_archive/research/README.md). Units archived before
2026-10-30 were reshaped into the same thread layout on 2026-10-30 — moves and
title pages only; their bodies were kept and only relative links repaired.

Card status is one enum per pool, and `pnpm openspec:check` rejects a value
outside it:

| Pool | States |
|---|---|
| issues | `推敲中` → `已完备` (or `需要人`) → `已结` |
| bugs | `调查中` → `修就绪` → `已落修` → `已修` |
