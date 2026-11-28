# Proposal: pev-template-headers-and-validate-integrity

## Why

Real PEV-A runs hit seven consecutive `check:pev` failures and an independence bypass (`BUG-316`):
1. `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md` wrapped `<n>` and `<64-hex>` in backticks (`- source_iteration: \`<n>\``), causing agents following the template verbatim to fail `checkLaneHeaders` exact string matching (`\`0\` does not match 0`).
2. `checkValidatorEvidence` (`packages/bizsim-pack/src/lib/gates/pev.mjs`) checked whether a `validator` child session existed and `validated_by` named `'validator'` or a validator child id, but did not detect direct `tool/call` mutations by the linked Lead session targeting `pev/<lane>/iter-<n>/VALIDATE.md`.
3. `VALIDATE.template.md` and `presets/validator/skills/pev-validate/SKILL.md` did not warn clearly enough about strict `pass|fail` cell values, exact `## Findings` headings, single-table sections (`G13`), and Lead non-interference.

## 可观察断言

- 入口: 复制 `scaffold/templates/run/pev/a/PLAN.template.md` 替换占位符后执行 `bsim check <run> --gate pev`；或在已关联 Lead 会话日志存在写/改 `VALIDATE.md` 的 `tool/call` 时执行 `bsim check <run> --gate pev`。
- 看到: 按模板替换占位符的 `PLAN.md` 一次通过 `check:pev`；若 Lead 会话直接写、编辑或用 mutating bash 修改过该迭代的 `VALIDATE.md`，`check:pev` 拒批并点名越权工具，而 Lead 只读 `VALIDATE.md` 仍正常通过。
- 反例: 若恢复 `PLAN.template.md` 反引号或移除 `checkLeadValidateTampering`，`tests/lib/gates/pev-contract.e2e.mjs` (`PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md`) 必红。

## What Changes

- Remove backticks around `<n>` and `<64-hex>` in `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`.
- Add `toolCallWritesValidate` and `checkLeadValidateTampering` to `packages/bizsim-pack/src/lib/gates/pev.mjs` inspecting linked Lead session `tool/call` events (write/edit tools and mutating shell commands targeting `${rel}/VALIDATE.md`), failing `checkPev` while preserving read-only access and unavailable-home graceful behavior.
- Clarify strict machine-parsed constraints in `packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md` and `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md` (+ `snapshots/surface/assembled.json`).
- 明确不做：不改变已存在的历史 `ASSESSMENT.md` 基线指纹格式，也不禁用 Lead 读取 `VALIDATE.md` 或撰写 `PLAN.md`/`EXECUTE.md`/`DISPOSITION.md`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: `PEV-A PLAN` template carries unquoted header placeholders and `checkPev` rejects lanes where the Lead session log directly mutates `VALIDATE.md`.

## Impact

- Owner files: `packages/bizsim-pack/scaffold/templates/run/pev/a/PLAN.template.md`, `packages/bizsim-pack/scaffold/templates/run/pev/a/VALIDATE.template.md`, `packages/bizsim-pack/presets/validator/skills/pev-validate/SKILL.md`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `snapshots/surface/assembled.json`, `tests/lib/gates/pev-contract.e2e.mjs`
- Compatibility: legitimate `validator` writes to `VALIDATE.md` and Lead read/check commands pass identically; when `DSH_HOME` or session log is absent, existing graceful degradation remains.
- Acceptance: `pev-contract.e2e.mjs`, `iteration-binding.e2e.mjs`, `artifact-gates.spec.mjs`, `presets.spec.mjs`, `surface.spec.mjs`, `document-only.test.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-316-pev-template-backticks-and-lead-editing-validate`
- change_count: 1
- this_change: pev-template-headers-and-validate-integrity
- carried_issues: none
- why_this_many: Single PEV template + validator independence contract across `PLAN.template.md`, `VALIDATE.template.md`, `pev-validate/SKILL.md`, and `gates/pev.mjs`.
- not_split_because: Template formatting, skill constraints, and `checkPev` Lead-tampering enforcement serve the same PEV gate pass criteria.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- seam: gate
- bounded question: How should `checkPev` prevent template header mismatches and detect Lead session tampering with `VALIDATE.md`?
- adjacent contracts: `session-log.mjs` (`describeSessionLookup`, `forEachSessionEvent`), `validator` `pev-validate` skill
- evidence seam: `tests/lib/gates/pev-contract.e2e.mjs`
- not in scope: altering PEV-C candidate `plan_digest` rules or post-validated `ASSESSMENT.md` schema
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/pev.mjs`
- discovery entry: `bsim check <run> --gate pev`
- earliest capture layer: `tests/lib/gates/pev-contract.e2e.mjs`
