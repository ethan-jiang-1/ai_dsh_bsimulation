## ADDED Requirements

### Requirement: AST error-collapse and JSON-dereference rules cover tail fallbacks, empty containers, and multi-statement JSON.parse

`checks/gates/document-only.mjs` SHALL flag `new Map()` / `new Set()` sentinel returns, unguarded catch-block fallback assignments, trailing sentinel returns after partial error-class branches in `no-silent-error-collapse`, and multi-statement unguarded `const x = JSON.parse(...); x.prop` dereferences in `no-unchecked-json-deref`.

#### Scenario: Tightened AST rules reject subtle catch collapses and unchecked JSON locals

- **WHEN** `violationsIn` inspects `catch (e) { if (e instanceof GrammarError) return { unreadable: t }; return null; }`, `catch { return new Map(); }`, `catch { version = 1; }`, or `const d = JSON.parse(raw); return d.items;`
- **THEN** `violationsIn` reports the corresponding `no-silent-error-collapse` or `no-unchecked-json-deref` violation
- **AND** clean `readJsonObject` / `parseJsonObject` readers and guarded `catch` blocks that rethrow unknown errors pass without violations

### Requirement: Strict null-check floor includes client surfaces and Bug-227..247 domain modules

`checks/gates/static-shapes.mjs#STRICT_FILES` SHALL include the domain and Cockpit client modules repaired across `BUG-227..BUG-247`, and `checks/mutants/run.mjs` SHALL enforce active mutation kills on those invariants.

#### Scenario: Expanded STRICT_FILES and new mutants pass repository verification

- **WHEN** `node checks/verify/typecheck.mjs`, `pnpm test:mutants`, and `node --test tests/checks/gates/document-only.test.mjs tests/checks/gates/static-shapes.test.mjs` execute
- **THEN** all type checks, AST gate tests, and mutants pass cleanly
