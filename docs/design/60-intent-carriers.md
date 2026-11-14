# 60 — Intent carriers

> Read when: you are deciding which file should carry an intent.

| Intent | Carrier | Lifecycle | Not |
|---|---|---|---|
| Unclear problem | `_backlog/issues/` | `推敲中` → `待落地` (or `需要人`) → `已结`; a decided `## Change map` at `待落地`; `review` recorded at close | spec |
| Long analysis / blueprint | `_backlog/research/` | `调研中` → `已定性`; archive the whole thread by directory | authority |
| Defect | `_backlog/bugs/` | `调查中` → `修就绪` → `已落修` → `已修` (+`不修`/`需要人`); `fix` names the change | change |
| Method | `_backlog/methods/` | living; `issues-to-openspec` is the bridge | task queue |
| Revisit condition | `_backlog/triggers.md` | active → fired/retired | decision |
| Capability contract | `openspec/specs/<cap>/spec.md` | current; changes only via archive | docs |
| Change proposal/design/tasks | `openspec/changes/<id>/` | proposed → applied → archived (convention; no stored field); manual `openspec/AGENTS.md` | backlog |
| Review record | card/title-page frontmatter | `review: agent|user|skipped`, `reviewed`, `reviewer`, `review_note`; a guard, not a state | state machine |
| Decision rationale | `openspec/changes/<id>/design.md` | change-scoped | docs/design |
| Decision index | `docs/decisions.md` | two routing tables (`Active decisions` + `Superseded / Void`); one ≤160-character present-tense line and one home link per D-* | rationale dump |
| Current architecture/guide | `docs/design/`, `docs/guides/` | now only | history |
| Product run | `<workspace>/runs/case-<slug>/` | gitignored data | docs |
| Run objective / cross-turn continuation | DSH goal (`create_goal`/`update_goal`) on the Lead session | active → complete/blocked; disarmed on resume/fork | phase/retry scheduler or business state |

A run has one goal created at the first human turn; H0/H1/H2 are in-turn gates; the trace gate requires the terminal goal at close. There is no `notes/` lifecycle directory and no `_backlog/plans/`. The card state
machine is [_backlog/AGENTS.md](../../_backlog/AGENTS.md); the change lifecycle is
[openspec/AGENTS.md](../../openspec/AGENTS.md); the bridge is
[`_backlog/methods/issues-to-openspec.md`](../../_backlog/methods/issues-to-openspec.md).

## See also

- The bridge between intent and contract: [issues-to-openspec](../../_backlog/methods/issues-to-openspec.md)
- Where each decision's rationale lives: [decisions](../decisions.md)
