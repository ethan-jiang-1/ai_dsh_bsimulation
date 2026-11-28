## ADDED Requirements

### Requirement: Cockpit Studio derives readable basis labels and strips scenario Markdown syntax

When `BASIS.md` or `basis.json` uses the canonical 13-column schema without explicit `label`/`title` fields, `buildStudioDetail` SHALL derive a readable non-empty `basis.items[].label` (retaining explicit labels when present). In `readScenarios`, it SHALL recognize `delta`/`关键差异`/`差异`/`vs_base` columns and strip inline Markdown markers (`**`, `__`, `` ` ``) before clipping to length caps.

#### Scenario: Canonical Basis and Chinese multi-column Scenarios project cleanly

- **WHEN** `buildStudioDetail` reads a case whose `basis.json`/`BASIS.md` lacks explicit `label`/`title` and whose `SCENARIOS.md` uses `进入结构` and `关键差异` containing long `**bold**` Markdown text
- **THEN** every `basis.items[].label` is a non-empty readable string (while explicit labels stay intact), `scenarios[0].delta` is populated, and `outputs`/`delta` contain no raw `**` Markdown delimiters
