# Proposal: markdown-currency-dollar-escape

## Why

`DshMarkdown` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` passes prose text verbatim into the host's `PRIMITIVES.MarkdownText`, which parses `$...$` as inline KaTeX math. When a brief or decision reason contains currency values alongside another `$` token (for example `$12k/mo` and `$k=0.05$`, or `$180k` and `$240k`), KaTeX consumes the span between the two dollar signs, stripping currency `$` characters and shredding intervening `**bold**` Markdown (`BUG-286`).

## 可观察断言

- 入口: 右侧 `BizSim` 简报或中栏全屏「决策」视图中使用 `DshMarkdown` 渲染含货币美元符号的正文
- 看到: 送入宿主 `MarkdownText` 的文本把非代码块/非公式语境下紧邻数字的货币 `$`（如 `$12k/mo`、`$180k–$240k`、`US$50`）转义为 `\$`，保证周边 `**bold**` 语法不被 `$...$` 公式配对吞并，同时保留代码块、行内代码、块级数学 `$$...$$` 与已转义 `\$` 原样输出
- 反例: 若移除 `DshMarkdown` 对 `$[0-9]` 货币符号的转义处理，`tests/contracts/cockpit-client.spec.mjs` 中 `DshMarkdown preserves currency dollar signs without hijacking prose bolding` 立即转红

## What Changes

- Add `escapeCurrencyDollars(text)` in `packages/bizsim-pack/src/client/dsh-primitives.mjs` to escape unescaped currency `$` before digits (`$(?=\d)`) outside fenced code blocks, inline code spans, `$$...$$` display math blocks, and pre-escaped sequences (`\$`).
- Apply `escapeCurrencyDollars` when delegating `DshMarkdown` content to the host `PRIMITIVES.MarkdownText` primitive (keeping fallback `<p>` text unescaped).
- Rebuild `packages/bizsim-pack/src/client/client.js` and add regression coverage in `tests/contracts/cockpit-client.spec.mjs`.
- 明确不做：不篡改底层已存储的 `DECISION.json` / `ASSESSMENT.md` 原文；不在非 `MarkdownText` 回退 `<p>` 中显示多余的反斜杠。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `DshMarkdown` escapes unescaped currency dollar signs before passing prose to host `MarkdownText`, preventing KaTeX spans from consuming currency and surrounding Markdown formatting.

## Impact

- Owner files: `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/contracts/cockpit-client.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: backward compatible; fallback `<p>` rendering and pre-escaped/code/display-math content remain unchanged.
- Acceptance: `tests/contracts/cockpit-client.spec.mjs` (`DshMarkdown preserves currency dollar signs without hijacking prose bolding`) and `pnpm backlog:prove-red BUG-286-markdown-currency-dollar-triggers-katex`.

## Decomposition

- source_issue: `BUG-286-markdown-currency-dollar-triggers-katex`
- change_count: 1
- this_change: `markdown-currency-dollar-escape`
- carried_issues: none
- why_this_many: single `DshMarkdown` host primitive boundary escaping currency tokens (`BUG-286`)
- not_split_because: escaping applies solely at the host `MarkdownText` handoff inside `dsh-primitives.mjs`
- landing_order: Wave C Change 6

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- seam: ui
- bounded question: How does `DshMarkdown` prevent currency amounts from opening remark-math / KaTeX spans in host `MarkdownText`?
- adjacent contracts: host primitive delegation in `openspec/specs/cockpit/spec.md`
- evidence seam: `tests/contracts/cockpit-client.spec.mjs`
- not in scope: altering host `MarkdownText` inside `vendor/dsh`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/dsh-primitives.mjs`
- discovery entry: `_backlog/bugs/BUG-286-markdown-currency-dollar-triggers-katex.md`
- earliest capture layer: `tests/contracts/cockpit-client.spec.mjs`
