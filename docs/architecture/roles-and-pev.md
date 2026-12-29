# Roles: Lean roster, fixed workers, PEV v2

> Read when: you are choosing a role, starting worker children, or designing a PEV lane.

## The rule

A role earns a **preset** only if at least one is true:

1. **authority boundary** — it must lack a tool (e.g. critic has no `ask_user`);
2. **context isolation** — it must not see another role's reasoning (panelist,
   validator);
3. **tool face** — it needs a materially different tool set (e.g. finance
   calculator);
4. **root entry / lifecycle** — it is a session entry (Lead).

Otherwise it is a **skill or lens**, not a preset.

## Lean roster (default)

| Preset | Owns | Does not | Tools |
|---|---|---|---|
| `lead` | entry/exit, H0/H1/H2, team assembly, synthesis, `present` | self-validate, decide business | fs, search, web, skill, todo, ask-user, goal, present, subagent, subagent-control (`send_message`, `list_agents`, `wait_agent`; `interrupt: false`), bash, `bizsim_enter_case`, `bizsim_methods`, `bizsim_state`, `bizsim_calc`, `bizsim_check`, `bizsim_case`, `bizsim_project`, `bizsim_transition` |
| `analyst` | one domain lens per task (market/finance/ops), evidence | human decisions, final | fs, search, skill, todo |
| `critic` | red team, evidence quality, kill criteria | ask user, present, delegate | fs, search, skill, todo |
| `panelist` | one independent verdict per lens | ask user, present, delegate | fs, skill |
| `validator` | independent PEV verdict | modify outputs, ask user | fs, skill |

Analyst and critic have no web face; research is a Lead-owned, approved batch.
A `restricted` source blocks web for the whole run; a `secret` source must not
enter the bundle (`simulation-basis`).

Optional: `finance` if a distinct calculator tool face is needed. Do not create
one preset per panel lens; one `panelist` + lens prompt.

## Worker topology

```text
Lead (root)
├─ analyst children (market/finance/ops lenses), critic child
├─ one-shot subagents: panelist ×3–5, validator
└─ PEV lanes in pev/ (file-based)
```

The Lead starts each role through a **fixed subagent tool** (`analyst`,
`critic`, `panelist`, `validator`); each tool binds its Agent Preset, so the
child gets the role tool face and persona, not the Lead composition. The spawn
brief carries the task and methodology. Panelist and validator are one-shot
children; analyst and critic are continuable and can be steered with
`send_message`.

## PEV v2

Two lanes, not one late node:

- **PEV-A** (before H1): validate Basis completeness, scenario logic, D-ID
  traceability, numeric consistency. Runs for `stress_test` and
  `decision_review`.
- **PEV-C** (before H2): validate the selected candidate against Basis/scenario
  and execution readiness. Runs only for `decision_review`.

Planner and Executor can be the Lead or `analyst` children. **Validator is
always an independent `validator` child.** Repair path: `VALIDATE -> new PLAN
-> new EXECUTE -> new VALIDATE`; the attempt cap is 3 total (`initial + two
retries`). Exhausting PEV-A writes `human_review_required` and hands off to
`bsim block` / human `block_disposition`; exhausting PEV-C terminal-blocks
the candidate route (refusing H2 and `FINAL`, handing off to `bsim block` /
human disposition). No `main_agent_roles` self-validation mode.

## Run-type roster

| Type | Roster |
|---|---|
| `quick_review` | Lead + analyst ×2 + critic |
| `stress_test` | Lead + analyst ×3 + critic + panelist ×3 + validator (PEV-A) |
| `decision_review` | Lead + analyst ×3 + critic + panelist ×5 + validator (PEV-A + PEV-C) |

## See also

- The method the roles execute: [simulation-method](simulation-method.md)
- Gate sets per phase: [run-state](run-state.md)
- Panel contract: [artifacts/expert-panel spec](../../openspec/specs/artifacts/expert-panel/spec.md)
- Orchestration contract: [agent/orchestration spec](../../openspec/specs/agent/orchestration/spec.md)
