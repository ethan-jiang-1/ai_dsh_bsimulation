## ADDED Requirements

### Requirement: AST domain linter enforces no-silent-error-collapse and no-unchecked-json-deref

`checks/gates/document-only.mjs` SHALL enforce TS-AST rules `no-silent-error-collapse` (rejecting `catch` blocks in product files that return sentinel `null`/`false`/`undefined`/`[]`/`{}` without inspecting `error.code`, `GrammarError`, or reporting the error unless justified on-line via `// bizsim-lint-allow no-silent-error-collapse: <reason>`) and `no-unchecked-json-deref` (rejecting direct property/index dereference on an unchecked `JSON.parse(...)` call).

#### Scenario: document-only flags unguarded catch return null and raw JSON.parse dereference

- **WHEN** a product module contains an unguarded `catch { return null; }` or `JSON.parse(raw).items` without a reasoned `bizsim-lint-allow` exemption
- **THEN** `checkDocumentOnly` fails naming `[no-silent-error-collapse]` or `[no-unchecked-json-deref]`
