# Design: agent-surface-spec-and-dual-track-sync

## Context

`packages/bizsim-pack/` ships two tightly coupled planes: deterministic software (`src/`, `scripts/bsim/`, `cordis.patch.yml`) and the model-visible agent plane (`presets/` with 5 presets + 11 skills, and `scaffold/` with the case manual and run templates). Prior to this change, `carrier-consistency.spec.mjs` verified phase reachability (`TRANSITIONS`), four template section sets, and `basis` skill columns/sections, leaving worker tool-face isolation, all-skill CLI/gate alignment, scaffold self-containment, and the 2 legacy `human:` trace rows in `agent/orchestration` unguarded or under-anchored.

## Goals / Non-Goals

- **Goals**:
  - Codify the 2 missing `agent/orchestration` requirements via standard OpenSpec delta (`8 → 10` requirements in `agent/orchestration`, `138 → 140` repo-wide).
  - Derive all CLI command and gate checks directly from real runtime exports (`COMMANDS` in `scripts/bsim/cli.mjs` and `GATES` in `src/lib/check.mjs`) — zero shadow lists.
  - Provide deterministic negative falsifiers proving unknown gates, unknown commands, repo-checkout leaks, and forbidden worker tools fail immediately.
  - Replace the 2 legacy `human:` rows in `docs/reference/spec-trace.md` with honest L1 carrier + L2 pinned `lead-short` replay schema tests (`recorded-turn-replay.e2e.mjs` already asserts verbatim prompt/catalog/schema parity on real DSH replay; live model compliance remains L3.5 `pnpm probe:eval`).
- **Non-Goals**:
  - Do not edit any shipped file under `packages/bizsim-pack/`.
  - Do not add API-key-dependent model calls into keyless CI suites.

## Decisions

- **Single source of truth for CLI & gates**: Import `COMMANDS` directly from `packages/bizsim-pack/scripts/bsim/cli.mjs` (safe to import without spawning due to `isDirectEntry()` guard) and `GATES` from `packages/bizsim-pack/src/lib/check.mjs`.
- **Token extraction for skills and scaffold**:
  - Match `(?:\.\/bin\/|\bbin\\|\b)bsim\s+([a-z][a-z0-9-]*)` (allowing `help` as built-in CLI help) and validate every token against `COMMANDS`.
  - Match `--gate\s+(?:<([^>]+)>|([a-z][a-z0-9_-]*))` splitting `<a|b|c>` lists so both single-gate skill invocations and `scaffold/AGENTS.md`'s `<structure|...|full>` catalog are checked verbatim against `GATES`.
  - Reject repo-checkout path leaks (`openspec/`, `_backlog/`, `vendor/dsh`, `checks/gates/`, `packages/bizsim-pack/`).
- **L1 + L2 graded trace anchoring**:
  - `Phase summaries and human checkpoints follow structured interaction cards`: prove via `carrier-consistency.spec.mjs` that Lead preset + `COMMUNICATION.md` + checkpoint skills carry the 5-line brief and single-card H0/Basis/H1/H2 rules, and that `snapshots/session/lead-short/tool-schemas.expected.json` + `system-prompt.expected.md` expose `ask_user_question` and the checkpoint rules (replayed keylessly by `recorded-turn-replay.e2e.mjs`; live model compliance stays L3.5 `pnpm probe:eval`).
  - `Lead maintains one durable run goal that yields at human checkpoints`: prove via `carrier-consistency.spec.mjs` that `lead` mounts `dsh-tool-goal` + `dsh-tool-ask-user` (workers mount neither), carries first-turn `create_goal` / pending-Ask no-advance yield / terminal `update_goal` rules, and that `snapshots/session/lead-short/tool-schemas.expected.json` pins `create_goal`, `get_goal`, `update_goal`, and `ask_user_question`.

## Alternatives

- **Alternative 1 — Hand-maintained shadow allowlists of CLI commands and gate names inside `carrier-consistency.spec.mjs`**: Rejected because a shadow list drifts the moment a CLI command or gate is added or renamed; importing live `COMMANDS` and `GATES` exports eliminates the second source of truth.
- **Alternative 2 — Keeping the 2 `agent/orchestration` rows as permanent `human:` remarks or running with-key LLM evals in PR CI**: Rejected because `human:` remarks go stale unchecked while with-key LLM calls violate `openspec/policies/agent-eval-and-harness.md` keyless PR discipline. Anchoring carrier + pinned L2 `lead-short` schemas in L1/L2 deterministic tests while keeping live compliance in L3.5 `pnpm probe:eval` gives honest, repeatable coverage.

## Risks / Trade-offs

- **Risk**: `spec-trace.spec.mjs` runs pre-archive inside `openspec:archive` (`map-guard.mjs`), so adding the 2 new rows to `spec-trace.md` before `openspec archive` merges the delta would fail with "extra rows".
- **Mitigation**: Update the 2 existing `human:` rows before `openspec:archive` (keeping 138/138 green for `map-guard`), immediately add the 2 new rows after `openspec:archive` merges the delta into `openspec/specs/agent/orchestration/spec.md` (140/140), and re-run `pnpm test:spec` + `pnpm verify:fast`.
