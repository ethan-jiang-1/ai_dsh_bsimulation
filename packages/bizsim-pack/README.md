# dsh-bizsim-pack

> Read when: you install the pack, author a preset, or need its limits.

The only publish unit. It contains:

- `cordis.patch.yml` — bundle rows: preset registry default, Agent Teams,
  subagent controls, `tool-present`;
- `presets/<role>/agent.cordis.yml` + `skills/` — Lean roster: `lead`,
  `analyst`, `critic`, `panelist`, `validator`;
- `workspace/` — run manual, NODES, method library, and run templates;
- `scripts/bsim/` — the product CLI (`init/status/list/index/digest/calc/check/advance/decide/session/feedback/trace/publish`);
- `src/` — host half (thin) and pure libraries.

## Install

In this repo, always install through the isolated dev home:

```sh
source dev/env.sh
pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
pnpm dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
```

Outside this repo, point `DSH_HOME` at the profile you mean to change. Never
write the global home by accident; see
[63-dev-environment](../../docs/guides/63-dev-environment.md).

Presets mount only in the **Web** surface. A headless run bypasses preset
composition; use a Web session to validate role content.

**Agent Teams composition is one-of-two.** This pack inserts `agent-team` and
`tool-agent-team` itself and disables the global `tool-subagent*` rows. Do not
also install `@deepseek-ai/dsh-experimental-agent-team-profile` in the same
profile; that layer would insert the same rows again. Pick the pack's rows or
the vendor profile, not both.

P0/P1 is source-mode: `exports["."]` points at `src/index.js`. `pnpm pack`
produces a working tarball for `dsh plugin add file:`; a build to `lib/` and
npm publishing remain later work.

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

- Source-mode: `exports["."]` points at `src/index.js`; no `lib/` build and no
  npm publish yet.
- No client bundle; the pack appears as the `BizSim Lead` preset and skills.
- The run template carries `FINAL.template.md`; FINAL may be written from
  `reviewed` onward after the H2 `candidate_disposition` row, and is published
  only at `closed`.
- Gates are structural and fail-closed; they do not replace human H1/H2
  judgment. Face-by-face limits: [evaluation](../../docs/evaluation.md).

## Feedback and trace

```sh
bsim session <run> --id session-…   # link the run to the DSH session log
bsim feedback <run> --text "…"      # append a curated feedback row
bsim trace <run> [--write] [--json] [--events] # summary, symptoms, timeline
bsim check <run> --gate trace       # session link + feedback file present
```

What each artifact is, and which one is authority:
[70-feedback-and-traces](../../docs/design/70-feedback-and-traces.md). The raw
trace is the DSH session log; never copy it into the run bundle.

## See also

- Acceptance faces: [evaluation](../../docs/evaluation.md)
- The run manual: [workspace/AGENTS](workspace/AGENTS.md)
