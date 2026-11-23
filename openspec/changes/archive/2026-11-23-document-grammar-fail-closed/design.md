# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-231` | Multiline comment close line reopens `<!--`, or fenced block contains ` ```text` | Hidden `## Secret Heading` / `## Should Be Fenced` leaks as visible section | `tests/lib/gates/grammar-combinatorial.spec.mjs :: multiline comment reopen on closing line and fence line with trailing text stay invisible` |
| `BUG-238` | `N`-backtick inline code span inside comment contains `M > N` backticks | `inlineCodeEnd` closes early on prefix of `M`, exposing `-->` and subsequent headings | `tests/lib/gates/grammar-combinatorial.spec.mjs :: inlineCodeEnd matches only exact-length backtick runs` |
| `BUG-244` | Commented line starting with `|` precedes real table, or delimiter row width != header width | Real table returns `null` (or skips `G13`), or `G11` fails to reject mismatched delimiter row | `tests/lib/method/document.spec.mjs :: parseDocument preserves tables after commented pipe lines and rejects G11 mismatched delimiter widths` |

## Context

All three defects live in the coupled `inlineCodeEnd` → `commentClose`/`stripComments` → `scanStructure` → `parseDocument` pipeline inside `packages/bizsim-pack/src/lib/document.mjs`.

## Goals / Non-Goals

- Goals: enforce exact-length backtick runs in `inlineCodeEnd`, whitespace-only closing fence suffix and same-line comment reopen re-stripping in `scanStructure`, and `visible[index - 1]` + `row = 1` delimiter width check in `parseDocument`.
- Non-Goals: no speculative rewrite of unrelated Markdown constructs; keep existing `G1`–`G21` corpus and `M1`–`M17` mutants green.

## Decisions

- Scan backtick runs in `inlineCodeEnd` by counting consecutive backticks at each candidate offset and accepting only `count === run`.
- Use `/^\s*(`{3,}|~{3,})[ \t]*$/` (or check `/^[ \t]*$/.test(match[2])`) for closing fences in `scanStructure`, and re-pass `line.slice(end + 3)` through `stripComments` when `inComment` closes mid-line.
- Check `isTableLine(visible[index - 1])` at `parseDocument` line 402 and check delimiter width from `row = 1` (labeling `row === 1` as `delimiter row` in the `G11` message).

## Alternatives

- Three separate sequential changes to `document.mjs`: rejected because the three functions form one tightly coupled parser pipeline in one owner file under the same CHARTER §12 contract.

## Risks / Trade-offs

- Low risk: existing `grammar-corpus.spec.mjs`, `grammar-combinatorial.spec.mjs`, `document.spec.mjs`, and `pnpm test:mutants` directly verify backward compatibility.

## Migration Plan

- None required.
