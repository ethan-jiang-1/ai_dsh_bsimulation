# Proposal: ingest-h0-skill-disclosure

## Why

Changes `ingest-coverage-contract` (1/3) and `ingest-receipt-cockpit` (2/3) established structured `manifest.json` readability signals and surfaced them in `sources` gate checks, host projections, and the Quickstart folder-import receipt bar. However, the Lead `start` skill still does not instruct the agent to inspect `rawOnly`, `signals`, `notices`, `bpTruncated`, or `omittedFromBp` uniformly across single-file `bsim ingest` and folder `_inbox-*` intake, nor to give the operator a plain-language readability receipt before the H0 card.

## 可观察断言

- 入口: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`（H0 开场流程，覆盖单文件 `bsim ingest` 与文件夹 `_inbox-*`）
- 看到: Step 1 统一核对 `manifest.json` 的 `summary.rawOnly`、`files[].signals`、`files[].notices`、`warnings`、`bpTruncated` 与 `omittedFromBp`（超限时直读 `extracted/*.md` 并禁宣称完整读取）；Step 4 在 `我先看到的` / `What I see first` 内用一句人话交底盲区或正面背书（不破 12 行上限与禁用词规则）
- 反例: 若删除 `rawOnly`/`omittedFromBp` 核对规则或删掉 Step 4 交底要求，`tests/contracts/kickoff-briefing.spec.ts` 必须变红

## What Changes

- 仅修改 `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` 正文 Step 1 与 Step 4（严禁改动第 1–4 行 YAML frontmatter 以守住 `skillCatalogBytes <= 2200`，严禁改动 `preset.patch.yml`）。
- 明确不做：不改 `preset.patch.yml`（剩余仅 32 B）、不改 `vendor/dsh/`、不新增运行依赖、不宣称静态契约检查等于真实模型遵循度。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: 在 `Start skill binds cwd and creates the case from the read BP at H0` 增加入库可读性信号核对与 H0 开场交底要求（保留既有 2 个场景并新增 1 个场景）。

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `tests/contracts/kickoff-briefing.spec.ts`
- Compatibility: 仅更新 on-demand skill 正文；不改变 `preset.patch.yml`、`skillCatalogBytes`、CLI 参数或 `state.json` schema。
- Acceptance: `tests/contracts/kickoff-briefing.spec.ts`、`tests/contracts/carrier-consistency.spec.ts`、`pnpm build:pack`、`pnpm verify --strict-warnings`、`pnpm test:spec`、`pnpm probe:eval -- --self-check`（诚实标注未跑真实模型轨迹）。

## Decomposition

- source_issue: `2026-12-26-01-ingest-coverage-and-readability-receipt`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: 按 `R-049`（单变更 `<= 2` capability）将 `#10` 拆为 backend 提取/门禁、驾驶舱只读回执、H0 skill 交底三片独立闭环。
- not_split_because: 单一 skill 正文更新与契约测试仅涉及 `agent/orchestration` 1 个 capability。
- landing_order: ingest-coverage-contract → ingest-receipt-cockpit → ingest-h0-skill-disclosure

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- seam: skill
- bounded question: 如何让 `start/SKILL.md` 在不触碰 `preset.patch.yml` 和 YAML frontmatter 的前提下，对单文件与文件夹一视同仁地在 H0 开场前用人话交底 `manifest.json` 读取盲区或正面背书？
- adjacent contracts: `shared/ingest-contract.ts`（1/3 & 2/3）、`tests/contracts/kickoff-briefing.spec.ts`
- evidence seam: `tests/contracts/kickoff-briefing.spec.ts` + `tests/contracts/carrier-consistency.spec.ts` + `pnpm probe:eval -- --self-check`
- not in scope: `preset.patch.yml`、YAML frontmatter、真实模型在线轨迹评测
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`
- discovery entry: Lead `start` skill（无绑案 H0 入口）
- earliest capture layer: `tests/contracts/kickoff-briefing.spec.ts`
