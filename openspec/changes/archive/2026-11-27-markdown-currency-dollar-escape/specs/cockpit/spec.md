# Delta for cockpit

## ADDED Requirements

### Requirement: DshMarkdown escapes currency dollar signs before host MarkdownText handoff

When `DshMarkdown` delegates rendering to host `PRIMITIVES.MarkdownText`, it SHALL escape unescaped currency tokens (`$` immediately followed by a digit) outside fenced code blocks, inline code spans, `$$...$$` display math blocks, and pre-escaped `\$` sequences as `\$` so inline KaTeX parsing does not swallow currency values or surrounding Markdown formatting, while leaving fallback plain `<p>` rendering unescaped.

#### Scenario: Currency figures alongside other dollar tokens or emphasis keep intact formatting

- **WHEN** `DshMarkdown` renders `"Cash runway supports a capped pilot ($12k/mo); keep **stop-loss** at $k=0.05$."` via host `PRIMITIVES.MarkdownText`
- **THEN** `MarkdownText` receives `"Cash runway supports a capped pilot (\\$12k/mo); keep **stop-loss** at $k=0.05$."`
- **AND** fenced code blocks, inline code `` `$12k` ``, `$$x + $1$$` display math, and already-escaped `\$99` remain unchanged, while non-host fallback `<p>` keeps raw unescaped currency text
