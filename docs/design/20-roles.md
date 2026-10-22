# 20 — Roles: Lean roster, Agent Team, PEV v2

> Read when: you are choosing a role, spawning teammates, or designing a PEV lane.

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
| `lead` | entry/exit, H0/H1/H2, team assembly, synthesis, `present` | self-validate, decide business | fs, web, skill, todo, ask-user, goal, present, subagent, bash |
| `analyst` | one domain lens per task (market/finance/ops), evidence | human decisions, final | fs, search, skill, todo |
| `critic` | red team, evidence quality, kill criteria | ask user, present, delegate | fs, search, skill, todo |
| `panelist` | one independent verdict per lens | ask user, present, delegate | fs, skill |
| `validator` | independent PEV verdict | modify outputs, ask user | fs, skill |

Analyst and critic have no web face; research is a Lead-owned, approved batch.
A `restricted` source blocks web for the whole run; a `secret` source must not
enter the bundle (`simulation-basis`).

Optional: `finance` if a distinct calculator tool face is needed. Do not create
one preset per panel lens; one `panelist` + lens prompt.

## Agent Team topology

```text
Lead (root)
├─ teammates: analyst (market/finance/ops lenses), critic
├─ one-shot subagents: panelist ×3–5, validator
└─ PEV lanes on the Team task board
```

Teammates **inherit the Lead composition**; their role identity is carried by
the spawn brief + the methodology skill they are told to read. Panelist and
validator are one-shot subagents with their own presets, so they get a clean
tool face and no Lead history.

## PEV v2

Two lanes, not one late node:

- **PEV-A** (before H1): validate Basis completeness, scenario logic, D-ID
  traceability, numeric consistency. Runs for `stress_test` and
  `decision_review`.
- **PEV-C** (before H2): validate the selected candidate against Basis/scenario
  and execution readiness. Runs only for `decision_review`.

Planner and Executor can be teammates or subagents. **Validator is always an
independent subagent.** Repair path: `VALIDATE -> new Planner task -> new PLAN
-> new EXECUTE -> new VALIDATE`; max 2 rounds, then escalate verbatim to H1/H2.
No `main_agent_roles` self-validation mode.

## Run-type roster

| Type | Roster |
|---|---|
| `quick_review` | Lead + analyst ×2 + critic |
| `stress_test` | Lead + analyst ×3 + critic + panelist ×3 + PEV-A |
| `decision_review` | above + panelist ×5 + PEV-C + validator |

## See also

- The method the roles execute: [30-simulation-method](30-simulation-method.md)
- Gate sets per phase: [50-run-state](50-run-state.md)
- Panel contract: [expert-panel spec](../../openspec/specs/expert-panel/spec.md)
