# Proposal: agent-surface-budget

## Why

Model-visible surface byte ceilings and KV-Cache prefix risks were previously enforced only by the read-only `probes/analyze/surface-audit.ts` analyzer (`show` surface), while `reference/COMMUNICATION.md` (10.2 KB) and `reference/OPERATIONS.md` (11.3 KB) exceeded 4 KB hotspot budgets, the four worker presets (`analyst`, `critic`, `panelist`, `validator`) omitted `instructionFileCandidates`, `panelist` imposed hard `(3)/(3)/(3)/(2)` padding quotas, and H0 guidance did not allow marking `Stop / 补充材料` `(Recommended)` or state a concise slug naming rule.

## 可观察断言

- 入口: `pnpm verify:fast` (`surface-source` gate), `pnpm probe:surface-audit`, `packages/bizsim-pack/scaffold/templates/run/reference/{COMMUNICATION,OPERATIONS}.md`, worker `preset.patch.yml`, `panelist` `panel-review` skill, and Lead `start` skill.
- 看到: `surface-source` fails on unbudgeted >4096 B files, audited ceiling overruns, volatile runtime expressions, static ISO timestamps, volatile prefix variables, and `AGENTS.md` >100 lines without adding a 33rd gate; `COMMUNICATION*.md` and `OPERATIONS*.md` split into `<4 KB` topic files behind 1-hop indexes; all four worker presets declare `instructionFileCandidates: [AGENTS.md, CURRENT.md]` within the `16500 B` total patch ceiling; `panelist` relaxes padding quotas compatibly; H0 allows `Stop / 补充材料 (Recommended)` on unusable material and states a slug naming principle.
- 反例: Adding an unbudgeted >4096 B file or `Date.now()` / ISO timestamp / `{{timestamp}}` under `packages/bizsim-pack/scaffold/`, or growing split `COMMUNICATION.md` past 4096 B, fails `surfaceSourceProblems(root)`; removing `CURRENT.md` from a worker preset or restoring `(3)/(3)/(3)/(2)` fails `tests/contracts/presets.spec.ts`.

## What Changes

- Merge `surface-audit` byte-ceiling and KV-Cache prefix redlines into existing `checks/gates/surface-source.ts` via shared pure predicates reused by `probes/analyze/surface-audit.ts` (zero new gate; `GATE_LIST.length === 32`).
- Split `reference/COMMUNICATION.md` into `COMMUNICATION.md` (1-hop index + §0), `COMMUNICATION-ZH.md`, `COMMUNICATION-RULES.md`, and `COMMUNICATION-EN.md` (each `<4 KB`), and split `reference/OPERATIONS.md` into `OPERATIONS.md` (1-hop index + Decision brief + Failure/Do not), `OPERATIONS-HITL.md`, `OPERATIONS-STATE.md`, and `OPERATIONS-COMMANDS.md` (each `<4 KB`); remove `COMMUNICATION.md` and `OPERATIONS.md` from `SURFACE_HOTSPOT_CEILINGS`.
- Add `instructionFileCandidates: [AGENTS.md, CURRENT.md]` to `analyst`, `critic`, `panelist`, and `validator` `preset.patch.yml` (verified against `vendor/dsh/packages/context/agent-instructions/src/config.ts`), tightening redundant worker delivery-language parenthetical text so `sizes.totals.patchBytes <= 16500`.
- Relax `panelist` hard `(3)/(3)/(3)/(2)` quota to at most 3 decision-impacting items (`kill_criteria` optional; no padding quota) while keeping `checkPanel` compatible with legacy `>= 3` item verdicts.
- Allow H0 `Stop / 补充材料` `(Recommended)` when material is unusable (docs/prompt only, preserving `Confirm option (recommended first)` and without changing gate allow/deny) and add one concise slug naming principle (decision object, not filename/date).
- 明确不做：不新增第 33 道门禁；不修改 `vendor/dsh/`；不修改 `checkPanel` 或 H0 门禁的 allow/deny；不提前向 `docs/reference/spec-trace.md` 写入尚未合并到主规范的 ADDED 行；不涉及 `subagent-receipts-and-h1-guard` 的受保护面改动。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run/gates`: `surface-source` additionally enforces model-surface byte ceilings and KV-Cache prefix hygiene using shared pure predicates without adding a new gate.
- `agent/orchestration`: Worker presets declare `instructionFileCandidates: [AGENTS.md, CURRENT.md]`; `panelist` drops padding quotas; `COMMUNICATION*.md` and `OPERATIONS*.md` split into `<4 KB` topic files behind 1-hop indexes; `start` skill allows `Stop / 补充材料 (Recommended)` on unusable material and states the slug naming rule.

## Impact

- Owner files: `checks/gates/surface-source.ts`, `probes/analyze/surface-audit.ts`, `packages/bizsim-pack/scaffold/templates/run/reference/{COMMUNICATION,COMMUNICATION-ZH,COMMUNICATION-RULES,COMMUNICATION-EN,OPERATIONS,OPERATIONS-HITL,OPERATIONS-STATE,OPERATIONS-COMMANDS}.md`, `packages/bizsim-pack/presets/{analyst,critic,panelist,validator}/preset.patch.yml`, `packages/bizsim-pack/presets/panelist/skills/panel-review/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/surface/assembled.json`, `checks/README.md`
- Compatibility: Legacy `>=3`-item panel verdicts continue passing `checkPanel`; `reference/COMMUNICATION.md` and `reference/OPERATIONS.md` remain stable 1-hop entry paths; `start/SKILL.md` retains `Confirm option (recommended first)` and stays under `6270 B`; `sizes.totals.patchBytes` stays under `16500 B`.
- Acceptance: `pnpm build:pack`, `pnpm surface:record`, `pnpm probe:surface-audit` (`status=clean`, 0 violations, 0 KV-cache risks), targeted vitest suites, `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-12-27-shape-agent-delivery`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Three distinct contract seams under `2026-12-27-shape-agent-delivery`: `agent-projection-levers` (`bsim` levers + `check --json` hint parity), `agent-surface-budget` (surface gate + reference splits + worker instruction candidates + panelist quota + H0 copy), and `subagent-receipts-and-h1-guard` (protected receipts/journal/H1 guard).
- not_split_because: Every item in this change tunes the same non-protected model-visible surface budget and prompt hygiene seam verified together by `surface-source`, `surface-audit`, and preset contract suites.
- landing_order: `agent-projection-levers` -> `agent-surface-budget` -> `subagent-receipts-and-h1-guard`

## Change Focus

- primary owner: `checks/gates/surface-source.ts`
- seam: gate
- bounded question: Does `surface-source` block surface byte-ceiling and KV-Cache prefix regressions with zero new gate while keeping split references, worker presets, panelist instructions, and H0 guidance within resident budgets?
- adjacent contracts: `probes/analyze/surface-audit.ts`, `tests/contracts/presets.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/kickoff-briefing.spec.ts`, `tests/contracts/executive-language.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`
- evidence seam: `tests/checks/gates/surface-source.test.ts`, `tests/checks/analyze/surface-audit.test.ts`, `tests/contracts/{presets,preset-instruction-truth,doc-contract,carrier-consistency,kickoff-briefing,executive-language,surface}.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts`
- not in scope: Protected protocol changes (`subagent-receipts-and-h1-guard`), `vendor/dsh/`, `docs/reference/spec-trace.md` pre-archive edits, `bsim` CLI lever changes (`agent-projection-levers`).
- triggered policies: `openspec/policies/zero-approval-runtime.md` (unchanged), `openspec/policies/human-decision-boundaries.md` (H0 wording only; human still decides).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/surface-source.ts`
- discovery entry: `pnpm verify:fast` (`surface-source` gate) and `pnpm probe:surface-audit`
- earliest capture layer: `tests/checks/gates/surface-source.test.ts` (commit tier `surface-source`)
