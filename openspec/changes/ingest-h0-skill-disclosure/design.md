# Design

## Context

- Plane: model-visible agent plane（仅更新 on-demand `SKILL.md` 正文，不改 `preset.patch.yml`、不改 frontmatter）。
- Checked rejected: `R-001`, `R-015`, `R-049`（运行 `pnpm openspec:new --domain agent` 输出全部 5 条 agent 禁区已逐一核对）。
- 硬天花板：`packages/bizsim-pack/presets/*/preset.patch.yml` 总计 `16,468 / 16,500 B`（仅剩 32 B），`skillCatalogBytes <= 2200`；本片严禁修改任一 `preset.patch.yml` 或 `start/SKILL.md` frontmatter。

## Goals / Non-Goals

- Goals:
  - 让 `start/SKILL.md` Step 1 显式要求无论单文件 `bsim ingest` 还是文件夹 `_inbox-*`，均核对 `manifest.json` 的 `summary.rawOnly`、`files[].signals`、`files[].notices`、`warnings`、`bpTruncated` 与 `omittedFromBp`；被截断挤出主摘要的文件直接读 `extracted/*.md`，并禁止把存在盲区/截断/`raw_only` 的材料宣称为已完整读取。
  - 让 `start/SKILL.md` Step 4 在 `我先看到的` / `What I see first` 内用一句人话交底读取回执（有盲区时点明文件名/页码或未解析项并提示可直接补充或继续推演；全部正常时给出一句正面背书），同时保持 12 行上限与禁用词边界。
- Non-Goals:
  - 不改动 `preset.patch.yml`、frontmatter 或其他 skill。
  - 不从静态载体测试推断真实模型遵循度（诚实注明未跑 live LLM 轨迹）。

## Decisions

- 复用现有 Step 1 与 Step 4 结构，不新增顶级步骤，防止破坏 `tests/contracts/kickoff-briefing.spec.ts` 的 `Opening line → Triage → Kickoff briefing → Ask one H0 card` 顺序断言与禁用词句边界。
- 提示文案保持经理人白话（不把 `manifest.json`、`signals`、`omittedFromBp`、`raw_only` 等工程词直接说给用户听，只让模型在内部读取这些字段后用人话交底）。

## Alternatives

- 将交底规则写入 `presets/lead/preset.patch.yml`：放弃——违背 `R-015` 且会突破 `16,500 B` 常驻预算天花板（当前仅剩 32 B）。
- Promote to openspec/rejected/: no (local-only skill disclosure aligned with existing R-015)

## Risks / Trade-offs

- 静态载体测试仅证明 skill 文档已写清指令；真实模型在 H0 对话中是否稳定执行该交底仍需后续带凭据轨迹评测（`probe:trajectory`）。

## Migration Plan

none

## Open Questions

none
