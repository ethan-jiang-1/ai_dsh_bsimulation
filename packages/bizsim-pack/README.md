# dsh-bizsim-pack

The only publish unit. It contains:

- `cordis.patch.yml` — bundle rows: preset registry default, Agent Teams,
  subagent controls, `tool-present`;
- `presets/<role>/agent.cordis.yml` + `skills/` — Lean roster: `lead`,
  `analyst`, `critic`, `panelist`, `validator`;
- `workspace/` — run manual, NODES, method library, and run templates;
- `scripts/bsim/` — the product CLI (`init/check/advance/decide/publish/status`);
- `src/` — host half (thin) and pure libraries.

## Install (later round)

```sh
dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
```

Presets mount only in the **Web** surface. A headless run bypasses preset
composition; use a Web session to validate role content.

## Role roster

| Preset | Purpose |
|---|---|
| `lead` | entry/exit, H0/H1/H2, team assembly, synthesis, `present` |
| `analyst` | one domain lens (market/finance/ops) per task |
| `critic` | red team and evidence quality |
| `panelist` | one independent expert verdict |
| `validator` | independent PEV verdict |

`finance` is not a preset in v1; add it only when a calculator tool face is
required (see `docs/decisions.md` D3 and `_backlog/triggers.md` T-001).

## Known limits

- P0 framework only: no UI, no real-model run, no npm publish.
- The run template's `FINAL.template.md` is copied, not `FINAL.md`; FINAL is
  created only at closure.
- `bsim` is a skeleton; its gates are structural, not business judgment.
