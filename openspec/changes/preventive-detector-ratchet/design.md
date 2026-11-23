# Design

## Context

`BUG-227..BUG-247` surfaced structural loopholes in `document-only.mjs` and `static-shapes.mjs`:
1. `catchInspectsOrReports` checked the whole catch block for any `instanceof` / `.code` check and suppressed diagnostics even when a trailing top-level `return null;` still collapsed unrecognised errors (`BUG-242`, `BUG-245`).
2. `isSentinelReturn` missed `new Map()` / `new Set()` (`assessment.mjs#sourceLedger`) and unguarded `catch` variable-assignment fallbacks (`BUG-237`).
3. `checkUncheckedJsonDeref` checked only inline `JSON.parse(...).prop`, missing `const d = JSON.parse(...); d.prop` in the same function/block scope (`BUG-228`, `BUG-232`, `BUG-236`, `BUG-237`).
4. `STRICT_FILES` only locked 10 files, and adding client surfaces failed with TS18047 on untyped `React = null` in `src/client/react.mjs`.

## Goals / Non-Goals

- Goals: close those three static blind spots cleanly using the existing TS AST parser, expand `STRICT_FILES`, fix newly flagged live siblings (`assessment.mjs`, `sources.mjs`, etc.), and add regression tests + killed mutants (`M37+`).
- Non-Goals: no full control-flow solver; intra-scope lexical ordering with explicit object-guard recognition is deterministic and low-noise.

## Decisions

- **Catch-block precision in `checkSilentErrorCollapse`**:
  - Recognize empty `new Map()` / `new Set()`, identifiers / literals / `version = <literal>` fallback assignments inside unguarded `catch` blocks (when `!catchInspectsOrReports`), AND inspect direct top-level `return <sentinel>` or fallback assignment statements at the end of a `catch` block even if an earlier `if` statement inspected `error` (unless the block throws or handles the fallback cleanly).
- **Intra-scope `JSON.parse` tracking in `checkUncheckedJsonDeref`**:
  - Within each block/function, track local variables bound to `JSON.parse(...)` until the variable sees an object check (`typeof v`, `isRecord(v)`, `Array.isArray(v)`, `!v && ...` or conditional `if (!v ...)`). Any `.prop` or `[k]` dereference while unguarded triggers `no-unchecked-json-deref` (respecting `// bizsim-lint-allow no-unchecked-json-deref: ...` where an explicit custom validator runs immediately below).
- **Client `React` JSDoc + `STRICT_FILES`**:
  - Annotate `export let React = /** @type {any} */ (null);` in `src/client/react.mjs` and add the `BUG-227..BUG-247` modules (`digest.mjs`, `manual.mjs`, `ledger.mjs`, `session-log.mjs`, `calc.mjs`, `research.mjs`, `hitl/egress.mjs`, `cockpit/cases.mjs`, `client/surfaces/{settings,process,actions}.mjs`) to `STRICT_FILES` (fixing any real nullable issues surfaced).

## Alternatives

- `none: extending the existing TS AST and tsc passes reuses the exact two gates in verify`.

## Risks / Trade-offs

- Tightening AST rules can flag legitimate fallback patterns; every flagged line is inspected in this change and either migrated to `readJsonObject` or checked explicitly.

## Migration Plan

- Update gates, clean live hits, rebuild `client.js`, export dist, verify all gates and mutants pass.
