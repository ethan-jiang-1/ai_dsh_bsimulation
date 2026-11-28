# Proposal: subagent-collaboration-skill-alignment

## Why

In real multi-agent runs (`BUG-318`), ambiguity in `simulate/SKILL.md` and `reference/OPERATIONS.md` caused three collaboration defects:
1. Lead prompts told all 9 subagents to reply via `send_message`, even though `send_message` exists only on Lead (one-way Lead-to-child steering) and child presets report via final output (`subagent-settled`).
2. Lead executed 21 redundant `bash sleep` polling steps waiting for background children instead of letting completion notifications wake Lead naturally.
3. Lead assumed `analyst`/`validator` had shell execution for `bsim calc`/`bsim check` and attempted manual edits instead of running CLI checks on Lead's own shell and routing `VALIDATE.md` repairs back to `validator`.

## 可观察断言

- 入口: 阅读安装包中的 `presets/lead/skills/simulate/SKILL.md` 与案例内 `reference/OPERATIONS.md`
- 看到: 文档明确指出 `send_message` 仅由 Lead 单向调用（子代理无此工具，完成后经最终回复交回）、禁止 `bash sleep` 轮询等待、且子代理无 shell（由 Lead 运行 `bsim calc`/`bsim check` 并将 `VALIDATE.md` 格式修正交回 `validator`）。
- 反例: 若撤回上述技能与操作手册修订，`tests/contracts/presets.spec.mjs` (`lead skills clarify one-way send_message, forbid bash sleep polling, and align child tool faces`) 必红。

## What Changes

- Clarify in `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md` and `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md` that `send_message` is Lead-only/one-way, children return via final output (`subagent-settled`), `bash sleep` polling is forbidden, and Lead owns shell CLI calls (`bsim calc`/`bsim check`) while routing `VALIDATE.md` fixes back to `validator`.
- Record the updated resident prompt surface in `snapshots/surface/assembled.json`.
- Add contract regression test in `tests/contracts/presets.spec.mjs`.
- 明确不做：不改动 `packages/bizsim-pack/src/` 运行时代码，也不向 `analyst`/`critic`/`panelist`/`validator` preset 开放通用 shell、`ask_user_question` 或 `present`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `snapshots/surface/assembled.json`, `tests/contracts/presets.spec.mjs`
- Compatibility: preserves child isolation and Lead resident prompt byte ceilings (`lead.patchBytes <= 6200`, `totals.patchBytes <= 16500`, `totals.skillCatalogBytes <= 2200`).
- Acceptance: `presets.spec.mjs`, `surface.spec.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS (`--skip-specs` doc/skill change).

## Decomposition

- source_issue: `BUG-318-subagent-send-message-mismatch-and-sleep-polling`
- change_count: 1
- this_change: subagent-collaboration-skill-alignment
- carried_issues: none
- why_this_many: Cohesive skill + run-manual instruction fix with zero `src/` runtime behavior changes (`--no-spec`).
- not_split_because: Both `simulate/SKILL.md` and `reference/OPERATIONS.md` align Lead's subagent collaboration mental model under one preset contract test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`
- seam: skill
- bounded question: How should Lead skill and run manual align Lead expectations with real child preset tool faces and reactive wakeup?
- adjacent contracts: child preset isolation (`analyst`/`critic`/`panelist`/`validator`), resident byte ceilings
- evidence seam: `tests/contracts/presets.spec.mjs`
- not in scope: modifying `preset.patch.yml` tool allowances or any `src/` code
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`
- discovery entry: Lead `simulate` skill & `reference/OPERATIONS.md`
- earliest capture layer: `tests/contracts/presets.spec.mjs`
