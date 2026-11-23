## ADDED Requirements

### Requirement: Case and JSON readers return discriminated ReadResult states without swallowing escapes

`read.mjs` SHALL export `readTextResult`, `parseJsonObject`, and `readJsonObject` returning `{ ok, status }` (`ok | absent | escaped | corrupt | unreadable`), rejecting `null`, arrays, and non-objects. `caseFiles.stat` SHALL return `null` only on `ENOENT`/`ENOTDIR` and propagate `GrammarError`. Product code SHALL NOT use uninspected `catch -> null/false` or direct `JSON.parse(...).prop` dereferences.

#### Scenario: caseFiles.stat propagates G18 symlink escape instead of returning null

- **WHEN** `caseFiles(runDir).stat('deliverables/FINAL.md')` targets a symlink escaping `runDir`
- **THEN** `caseFiles.stat` throws `GrammarError` (`G18`) rather than returning `null`

#### Scenario: readJsonObject classifies missing, escaped, corrupt, null JSON, and valid objects

- **WHEN** `readJsonObject` inspects a missing file, an escaping symlink, malformed JSON, valid JSON `null`/`[]`, and a plain JSON object
- **THEN** it returns `{ ok: false, status }` with `absent`, `escaped`, and `corrupt` respectively before returning `{ ok: true, status: 'ok', value }` only for plain objects
