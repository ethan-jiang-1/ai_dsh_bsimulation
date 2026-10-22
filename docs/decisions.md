# Decision ledger (D-*)

> Read when: you need the one-line index of durable decisions.

One line per durable decision. Rationale lives in the linked change design or
`_backlog/research/`; this page is an index, not a second authority.

| ID | Decision | Date | Why / where |
|---|---|---|---|
| D1 | DSH is the skeleton; vendor/dsh is a pinned submodule (`dsh-v0.2.1-rc.2`) | 2026-10-21 | Own runtime; `.gitmodules` + gitlink; see `vendor/README.md` |
| D2 | One publish unit: `packages/bizsim-pack` | 2026-10-21 | Ecosystem norm; split only on a second consumer |
| D3 | Lean roster: lead / analyst / critic / panelist / validator; Finance optional | 2026-10-21 | Presets only for authority/context/tool-face boundaries |
| D4 | Agent Teams is the main channel for full runs; panel and validator are one-shot subagents | 2026-10-21 | Team for collaboration; isolation for independence; partial evidence: [g8 agent-team](../_backlog/research/2026-10-22-g8-agent-team-partial.md) |
| D5 | PEV v2: PEV-A assessment lane + PEV-C candidate lane; no `main_agent_roles` self-validation | 2026-10-21 | Old PEV was candidate-only and could self-certify |
| D6 | No `notes/` layer and no `_backlog/plans/`; methods live in `_backlog/methods/` | 2026-10-21 | Fewer carriers; issue → change via `issues-to-openspec` |
| D7 | `bsim` is the only product state writer; product gates and dev gates are separate | 2026-10-21 | One state source; no self-reported green |
| D8 | Deterministic calculator is a separate model layer from Simulation Basis | 2026-10-21 | Basis is declared use; calculator outputs are `derived_metric` rows |
| D9 | One issue maps to the fewest OpenSpec changes (0/1/N); capability/landing boundaries decide, not files/tasks | 2026-10-22 | `backlog-change-cardinality`; Change map + Decomposition |
| D10 | Dev/agent runs use isolated `DSH_HOME=runtime/harness-home`; global `~/.dsh` and `3080` are read-only | 2026-10-22 | isolation contract + `dev-isolation` gate; no global installs/writes |
| D11 | Headless H0 answers come only from a run-scoped `human/ANSWERS.json`; H1/H2 stay human | 2026-10-22 | `headless-hitl-answerer`; fail-closed, intake/framed only; [observed](../_backlog/research/2026-10-22-headless-hitl-evidence.md) |
| D12 | FINAL is gated on the H2 `candidate_disposition` row, not on a phase; it may exist from `reviewed` | 2026-10-22 | `acceptance-satisfiable`; a phase-only rule could not express a `quick_review` close |
| D13 | `@fission-ai/openspec` is a pinned devDependency; `pnpm openspec:check` runs `validate --all --strict` plus change/card shape | 2026-10-22 | `openspec-flow-automation`; a PATH-only CLI made the bridge unreproducible |

## See also

- Where each decision's reasoning lives: [60-intent-carriers](design/60-intent-carriers.md)
- Archived change records: [changes/archive](../openspec/changes/archive/README.md)
