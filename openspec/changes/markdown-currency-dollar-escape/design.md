# Design: markdown-currency-dollar-escape

## Context

Host `MarkdownText` uses `remark-math` + KaTeX where `$...$` denotes inline math. Business decision briefs routinely quote dollar figures (`$12k/mo`, `$180k–$240k`, `$1.5M`) in the same paragraph as another currency amount or math symbol, causing remark-math to swallow intervening prose and break Markdown emphasis (`**stop-loss**`).

## Goals / Non-Goals

- Goals:
  - Escape unescaped `$` followed by a digit (`\d`) into `\$` before passing prose to `PRIMITIVES.MarkdownText`.
  - Preserve fenced code blocks (`` ``` ``, `~~~`), inline code spans (`` `...` ``), display math (`$$...$$`), and existing escapes (`\$`) untouched.
  - Keep non-host fallback `<p>` output unescaped so plain text never renders literal `\$`.
- Non-Goals:
  - Do not strip `$` or disable genuine display math `$$...$$`.

## Decisions

- Implement `escapeCurrencyDollars(text)` using a single ordered-alternation regex pass that matches fenced code blocks, inline code spans, `$$...$$` display math, backslash escape pairs, and unescaped `\$(?=\d)`. Only the final branch transforms `$` -> `\$`.

## Alternatives

- Escaping in backend Markdown serializers / `brief.mjs` templates: rejected because `briefDocument` receives arbitrary authored prose from `DECISION.json` fields and renders all prose snippets through `DshMarkdown`.

## Risks / Trade-offs

- Prose with `$var` (non-digit after `$`) without a second `$` remains untouched; only currency `$[0-9]` is escaped so standard LaTeX math like `$k=0.05$` still renders cleanly when intended.

## Migration Plan

- Single helper + 1 call site in `dsh-primitives.mjs`, rebuild `client.js`, test host primitive handoff in `tests/contracts/cockpit-client.spec.mjs`.
