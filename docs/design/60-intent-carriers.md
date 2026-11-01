# 60 — Intent carriers

> Read when: you are deciding which file should carry an intent.

| Intent | Carrier | Lifecycle | Not |
|---|---|---|---|
| Unclear problem | `_backlog/issues/` | `推敲中` → `已完备` (or `需要人`) → `已结`; `## Change map` is `pending`, `0`, `1..N`, or `carried_by` | spec |
| Long analysis / blueprint | `_backlog/research/` | living; link from issue/change | authority |
| Defect | `_backlog/bugs/` | `调查中` → `修就绪` → `已落修` → `已修` | change |
| Method | `_backlog/methods/` | living; `issues-to-openspec` is the bridge | task queue |
| Revisit condition | `_backlog/triggers.md` | active → fired/retired | decision |
| Capability contract | `openspec/specs/<cap>/spec.md` | current; changes via delta | docs |
| Change proposal/design/tasks | `openspec/changes/<id>/` | proposed → applied → archived (convention; no stored field) | backlog |
| Decision rationale | `openspec/changes/<id>/design.md` | change-scoped | docs/design |
| Decision index | `docs/decisions.md` | one line per D-* | rationale dump |
| Current architecture/guide | `docs/design/`, `docs/guides/` | now only | history |
| Product run | `<workspace>/runs/case-<slug>/` | gitignored data | docs |

There is no `notes/` lifecycle directory and no `_backlog/plans/`. An issue
graduates to a change through
[`_backlog/methods/issues-to-openspec.md`](../../_backlog/methods/issues-to-openspec.md).

## See also

- The bridge between intent and contract: [issues-to-openspec](../../_backlog/methods/issues-to-openspec.md)
- Where each decision's rationale lives: [decisions](../decisions.md)
