# Product glossary

> Read when: a product term is ambiguous or you are naming a new artifact.

Terms owned by the plugin product. DSH host terms live in `vendor/dsh`; governance
terms live in `openspec/config.yaml` and `_backlog/methods/`.

| Term | English | Definition | Carrier | Avoid |
|---|---|---|---|---|
| 商业推演 | Business Simulation | What-if reasoning over a BP, not a forecast | product capability | prediction, simulator engine |
| 推演包 | Run Bundle | One simulation instance, all variables | `runs/<slug>/` | project folder |
| 推演依据 | Simulation Basis | Declared-use ledger of BP claims, numbers, assumptions, gaps | `basis/BASIS.md` + `basis.json` | evidence source, truth source |
| 依据条目 | Basis Item (B-*) | One row: role, value, materiality, use_mode, status, revisit route | `basis/BASIS.md` | fact, assumption |
| 证据缺口 | Evidence Gap | A missing input that blocks or conditions a conclusion | B-* `status: missing` | guess, default |
| 有界假设 | Bounded Assumption | A human-authorized conditional posture with a revisit route | B-* / decisions | confirmed fact |
| 推演情景 | Scenario (S-*) | Driver values + outputs + sensitivity + trigger + human owner | `scenarios/SCENARIOS.md` | forecast, story |
| 决策判断条目 | Decision ID (D-*) | A traceable judgment with evidence, confidence, impact, review status | `assessment/DECISIONS.md` | raw evidence |
| 专家评审团 | Expert Panel | 3–5 independent expert lenses; structured verdicts; no averaging | `panel/` | roundtable, vote |
| 红队 | Red Team | Adversarial failure modes and kill criteria | `work/red-team.md` | second critic |
| 候选方案 | Candidate (C-*) | A comparable, verifiable plan proposal | `candidates/C*/PLAN.md` | final plan |
| PEV | Planner / Executor / Validator | Bounded validation lanes; PEV-A assessment, PEV-C candidate | `pev/` | business execution |
| 决策简报 | Decision Brief (FINAL) | Sole terminal deliverable | `deliverables/FINAL.md` | report, assessment |
| 推演轮次 | Iteration | One material cycle in a run | `state.json#iteration` | chat turn |
| 人类决策 | Human Decision | Business choice or adoption, recorded append-only | `decisions/DECISIONS.md` | agent conclusion |
| 硬停止 | Hard Stop | A protected invariant is invalid or uncertain | `bsim` status / issue | ordinary uncertainty |

**Workspace and case.** `runs/` is the **workspace**: a collection and a derived
index, never a state holder. One business question is one **case**, carried by
one run bundle directory `runs/<slug>/`; the directory holds the case's complete
product state. A new question is a new case; a rerun stays in its case (D20,
D32). Case is the product word; run bundle is the technical carrier. New cases
use `runs/case-<slug>/`; `_*` stays workspace meta, and legacy names are not
renamed (D33).

The case **compass** is `CURRENT.md`: question, phase, plain-language status,
next action, entry skill, gate, and FINAL path, derived by `bsim`. The question
is the one-line `RUN.md` `## Decision question`, written at H0; `frame/GOAL.md`
remains the frame authority. The case **map** is `README.md`; the phase contract
is `reference/PHASES.md`. The case manual `AGENTS.md` is a router, not a second
manual.

## Naming discipline

Package name, preset ids, tool wire names, event names, and slot names are
**identity**: decide once. Display names, panel titles, and UI copy are **skin**:
change freely.

## See also

- Vocabulary boundaries: [CONTEXT-MAP](../CONTEXT-MAP.md)
- The method these terms serve: [30-simulation-method](design/30-simulation-method.md)
