# Rejected: agent

## Scope

Rejected orchestration designs, forbidden model-visible prompt/skill patterns,
and eliminated role-topology routes for the `agent` domain
(`agent/orchestration`). Enforced by `checks/gates/rejected.mjs`.

## Active

### <a id="r-014"></a>R-014 — Splitting `finance` into a separate v1 preset or granting worker presets shell/web/HITL tools
- **Seam**: `skill`
- **Rejected**: Adding a dedicated `finance` preset in v1, or mounting `dsh-tool-bash`, `dsh-tool-web`, `ask_user_question`, `present`, `create_goal`, or subagent-control tools on worker presets (`analyst`, `critic`, `panelist`, `validator`).
- **Why**: Inflates resident context across every turn with no distinct calculator tool face today, and violates least-privilege role separation (allowing workers to bypass Lead orchestration, mutate `state.json`, or talk directly to the human/web).
- **Instead**: Keep the 5-role roster (`lead`, `analyst`, `critic`, `panelist`, `validator`) with Lead as sole shell/web/HITL/goal/present owner; load phase procedures on demand from `presets/lead/skills/`.
- **Reopen when**: `T-001` fires in `openspec/triggers.md` (finance analysis needs a distinct calculator tool face `analyst` cannot carry).
- **Origin**: `2026-11-11-worker-topology`, `docs/architecture/roles-and-pev.md` (Legacy: D3, D115)

### <a id="r-015"></a>R-015 — Loading full procedures into resident prompts or adding a second `CASE.md` run manual
- **Seam**: `skill`
- **Rejected**: Stuffing full phase procedures into resident preset patches (`lead` > 6,200 B, total patches > 16,500 B, skill catalog > 2,200 B), stripping Lead's pre-case intake guidance down to two bare lines, or creating a parallel `CASE.md` summary alongside `CURRENT.md` and `scaffold/AGENTS.md`.
- **Why**: Blows per-turn KV-cache/context budgets on every conversation turn, or conversely leaves Lead blind before `runs/case-*` exists; a second manual (`CASE.md`) duplicates `CURRENT.md` and drifts immediately.
- **Instead**: Keep resident patches strictly within byte ceilings, route procedures through on-demand skills and `scaffold/AGENTS.md` -> `reference/PHASES.md`, and keep `CURRENT.md` as the sole derived compass.
- **Reopen when**: `T-012` or `T-014` fires in `openspec/triggers.md` with fresh-agent probe evidence showing measurable navigation failure.
- **Origin**: `2026-10-23-agent-navigation`, `2026-11-28-pack-peers-and-context-budget` (Legacy: D34, D35)

### <a id="r-016"></a>R-016 — Polling subagents with `bash sleep` or passing per-call unbounded `timeout` to `ask_user_question`
- **Seam**: `skill | protocol`
- **Rejected**: Instructing Lead to poll child subagents in a `bash sleep` loop, sending two-way `send_message` pings where DSH uses reactive wakeups, or letting Lead pass a per-call `timeout` override (including unbounded blocking) to `ask_user_question`.
- **Why**: `bash sleep` burns turns and stalls sessions; unbounded `ask_user_question` timeouts hang runs indefinitely when a user closes the tab or switches away.
- **Instead**: Use Lead-only one-way delegation with reactive wakeups, enforce finite preset-level ask timeouts via host guard (`askTimeoutDecision`), and keep `validator` as sole writer of `VALIDATE.md`.
- **Reopen when**: never: reactive-wakeup and bounded-ask invariants (`T-030` in `openspec/triggers.md` retires only the custom `askTimeoutDecision` host guard in `Instead` once upstream DSH exposes a native preset-level `tool-ask-user` timeout clamp in `Config`).
- **Origin**: `2026-11-28-subagent-collaboration-skill-alignment`, `openspec/specs/agent/orchestration/spec.md`

### <a id="r-017"></a>R-017 — Merging H1 and H2 into one combined human question card or creating dangling goals on pure greetings
- **Seam**: `skill | protocol`
- **Rejected**: Combining H1 (`review_route`) and H2 (`candidate_disposition`) into a single `ask_user_question` card, or unconditionally calling `create_goal` on turn 1 even for pure greetings / capability Q&A.
- **Why**: Merging H1 and H2 conflates two distinct human authorization gates (letting an agent race to `FINAL.md` without an explicit post-review/post-candidate disposition); creating a goal on greetings leaves dangling unclosed goals when no simulation starts.
- **Instead**: Keep strictly one human decision card per checkpoint (H0 / Basis / H1 / H2) and create one durable run goal only once substantive business intake/framing begins, closing it cleanly on `publish` or H0 human stop.
- **Reopen when**: never: human decision boundary (`openspec/policies/human-decision-boundaries.md`, `CHARTER.md` §6).
- **Origin**: `2026-10-30-bizsim-question-checkpoints`, `2026-11-11-run-goal-contract`, `2026-12-04-concierge-intake-ui-and-lead-triage` (Legacy: D31, D116, D123)

### <a id="r-018"></a>R-018 — Hand-maintained shadow command/gate allowlists in carrier-consistency tests or translating structural Markdown headings
- **Seam**: `skill | gate`
- **Rejected**: Hardcoding shadow lists of `bsim` CLI commands or gate names inside `carrier-consistency.spec.mjs`, or translating structural Markdown headings / field keys / IDs (`## Decision brief`, `B-*`, `D-*`, `SRC-*`) into Chinese on `zh` runs.
- **Why**: Shadow allowlists silently drift the moment a CLI verb or gate is added or renamed; translating structural headings/IDs breaks deterministic artifact parsers and bilingual cross-gate parity.
- **Instead**: Import real `COMMANDS` and `GATES` directly from `packages/bizsim-pack` in carrier-consistency tests, and keep prose localized (`zh`/`en`) while structural headings and identifiers remain English.
- **Reopen when**: never: single-truth carrier and bilingual contract invariant.
- **Origin**: `2026-11-12-bilingual-run-language`, `2026-11-30-agent-surface-spec-and-dual-track-sync` (Legacy: D79, D118)

## Superseded

- none
