# Proposal: lead-reading-surface

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

一次真实 Lead 会话（dev home，2026-12-09，社区咖啡 BP）用 59 次工具调用读取已安装包自身的实现
（`$PACK/lib/bsim-cli.js`、`scripts/bsim/commands/*.ts`、`src/lib/*.ts`）来学每条门禁的规则——basis、sources、scenario、
panel、PEV、advance、plan……卡面所指的 DECISION.json 只占 9 次。被违反的契约：`agent/orchestration` 需求
*The Lead reads and searches only the workspace, the attachment store, and human-given paths*（行为句），以及同能力需求
*…every shipped gate template SHALL match the exact required headings its gate enforces* 与 `reference/PHASES.md` 的
`template = schema instance`。来源卡 `BUG-710-lead-reads-cli-source-for-decision-json`（solo）。无 spec delta：修复 conforms to 三条既有需求（见 `.openspec.yaml` 的 `x-conforms-to`）——*The Lead reads and searches only the workspace…*、*Shipped carriers stay aligned with phase and gate contracts*、*The brief carries the required depth by run type*。

## 可观察断言

- 入口: 一个已绑定案件的 Lead 回合——案件手册 `AGENTS.md` 作为 workspace 指令每回合注入；以及 `synthesize` 技能第 1 步（写 `assessment/DECISION.json`）
- 看到: 手册第 3 步写明「只读技能点名的内容，不读安装包的代码」；`reference/PHASES.md` 写明缺字段时跟着门禁的 `check` 提示走；`assessment/DECISION.template.json` 随每个新案发布，其枚举清单逐项对得上各自的唯一来源（门禁提示 / `DECISION_OPTIONS`）
- 反例: 把手册第 3 步改回原句，或删掉 PHASES.md 的规则段 → `tests/contracts/lead-reading-surface.spec.ts` 红；删掉模板 / 去掉一个受校验字段 / 改窄一个枚举清单 → `tests/contracts/template-skill-gate-conformance.spec.ts` 中对应测试红

## What Changes

- 案件手册 `scaffold/AGENTS.md` 第 3 步：`Read only what the skill names, not the pack's code. Do not scan the tree.`（入口预算 60 行 / 500 词之内：60 / 499）
- `reference/PHASES.md` 规则段新增一句：包的代码不是读取面——`lib/`、`src/`、`scripts/` 是门的实现；技能与 `*.template.*` 是契约，门禁的 `check` 提示点名它拒绝什么，照着改
- 新模板 `assessment/DECISION.template.json`（brief 门的样例实例：占位符列出合法枚举值与必填条件），`synthesize` 技能与 `reference/OPERATIONS.md` 指向它；`bsim init` 整树拷贝随带
- 明确不做：不改任何门禁的规则或提示文字；不改 Lead persona（R-015 常驻字节预算只有 76 B 余量，也不该动）；不调大案件手册的入口预算；不新增 trajectory smell（新测试/探针空间，另开 issue）；不为其它产物补模板或把「每条门禁都发布模板」写成契约（另开 issue 决定）；不声称模型会服从——活体行为未采集

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scaffold/AGENTS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`, `packages/bizsim-pack/scaffold/templates/run/assessment/DECISION.template.json`, `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`, `tests/contracts/lead-reading-surface.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts`, `tests/lib/run/on-demand.e2e.ts`, `tests/contracts/README.md`, `checks/test/suite-census.json`
- Compatibility: 向后兼容。新案件随附新手册、新 PHASES 与模板；已存在的同 schema 案件看到的是普通的包漂移（`bsim accept-pack` 或安装原包），没有 schema 或状态变化；门禁、CLI 输出不变。
- Acceptance: `tests/contracts/lead-reading-surface.spec.ts`、`tests/contracts/template-skill-gate-conformance.spec.ts`、`tests/lib/run/on-demand.e2e.ts`、`tests/contracts/doc-contract.spec.ts`（入口预算、门禁清单）、`tests/contracts/carrier-consistency.spec.ts`、`tests/contracts/presets.spec.ts`（R-015）、`pnpm backlog:prove-red BUG-710-…`（RED→GREEN）、`pnpm verify`、`pnpm test`。活体 `probe:trajectory` n≥3：未采集。

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `BUG-710-lead-reads-cli-source-for-decision-json`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one symptom, one contract (solo): the pack's code is the only complete one-read statement of each gate's rules, and nothing marks it off-limits.
- not_split_because: the reading boundary and the carded artifact's schema instance are one causal chain; a template alone leaves the other ~50 reads unaddressed, a boundary alone leaves the compliant path for DECISION.json at two or three gate iterations.
- landing_order: `lead-reading-surface`

## Change Focus

- primary owner: `packages/bizsim-pack/scaffold/`
- seam: skill
- bounded question: 不改门禁、不破入口预算的前提下，怎样让 Lead 不必、也不能把安装包的实现当作门禁契约来读？
- adjacent contracts: `agent/orchestration` 的常驻预算（R-015）与模板↔门禁对齐；`artifacts/decision-brief` 的按深度要求；`run/gates`（不变）
- evidence seam: `tests/contracts/lead-reading-surface.spec.ts`、`tests/contracts/template-skill-gate-conformance.spec.ts`（真实 `validateBrief` 与 `runGate`）、`pnpm backlog:prove-red`
- not in scope: any gate rule or message, the Lead persona, trajectory smells, templates for other artifacts, live model behaviour
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/scaffold/`
- discovery entry: the case manual's Start-here step 3 and the `synthesize` skill's first step
- earliest capture layer: `tests/contracts/lead-reading-surface.spec.ts`
