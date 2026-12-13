# Bugs

A bug is an observed defect, not a task list. The state machine, review matrix,
and commands are in [../AGENTS.md](../AGENTS.md); the diagnosis and repair
procedure is [bug-fix](../../openspec/methods/bug-fix.md).

## File name and ID

One file per bug: `BUG-<NNN>-<slug>.md`. The ID is the identity; `opened` is the
date. IDs are monotonic across the active pool, `_backlog/_archive/bugs`, and
`_backlog/_archive/ledger.json` (`watermark.nextBugIdFloor`), and
`pnpm backlog:new bug --slug <slug>` allocates the next one and updates the
counter below. Issues and research threads keep `YYYY-MM-DD-<slug>`.

**下一个缺陷号**：Next BUG ID = 732；已分配 BUG-001..074。

## Template

New cards come from `pnpm backlog:new bug --slug <slug> --title "..." --severity P1`.
The shape is owned by [`tools/backlog/templates/bug.md`](../../tools/backlog/templates/bug.md).

```yaml
---
status: 调查中
opened: YYYY-MM-DD
severity: P0 | P1 | P2
fix: none | <change-id>
---
```

Sections: `## 症状`, `## 根因`, `## 复现`, `## 本该红的检查`, `## 修复编组`,
`## 修好判据`, `## 红绿证据`, `## 修复关联`. The `fix` pointer is frontmatter;
the section carries evidence, not a second pointer.

## States

`调查中` → `修就绪` → `已落修` → `已修`, plus `不修` (won't fix / rejected) and
`需要人` (blocked on a named human). There is no `待审`; review is a record, not a
state. `已修` and `不修` are terminal; a regression is a new bug referencing the
old one.

## Guards

- `修就绪`: `## 根因` and `## 修好判据` have content; the fix is in the tree or
  planned. A P0 or a change touching a protected surface gets a `protected`
  change with human Approval, not a card rule.
- `已落修`: `fix` names the change; the fix is in the tree; the
  change may still be active. It also needs `## 红绿证据` (先红/后绿/变异 +
  reverse `diff`), a `- 永久回归: <file> :: <title>` line for every severity,
  and a system path in `## 修复关联`; `pnpm backlog:prove-red <id>` must show
  RED then GREEN.
- `已修`: the fix change is archived; `## 修复关联` has
  evidence; `review` recorded; the bug is archived.
- `不修`: `review: user|skipped` + a reason in `review_note`; archived.
- `需要人`: `blocked_by: human:<name>`; only a user answer moves it.

## Fix pointer

- `fix: <change-id>`: the fix lands through an OpenSpec change; `openspec:new`
  sets it, and the same change archives with the bug. A **cluster** of bugs that
  share one contract family (one rule, in one owner or a small set of owners that
  must apply it) names one change; the primary is the change's `--issue`, the
  rest are `--carried`, and each card keeps its own red→green. Record the
  decision in the primary card's `## 修复编组`; the pass and the split criteria
  are in [bug-fix](../../openspec/methods/bug-fix.md).
- `fix: direct`: retired. A bug without a change is not fixed; test/tooling-only
  fixes use a `skip_specs` change.
- `fix: none`: not yet chosen; legal only before `已落修`.

## Closeout

The bug and its fix change archive in one closeout:
`pnpm openspec:archive <change> --issue <bug> --close --review ...`. The closeout
sets `已修` and archives the card. In a cluster the primary closes with the
change; each carried bug closes with a repeat of the command and its own
`--note` (the archived change is idempotent). Do not copy the primary's note —
each card records its own `prove-red` RED/GREEN.
