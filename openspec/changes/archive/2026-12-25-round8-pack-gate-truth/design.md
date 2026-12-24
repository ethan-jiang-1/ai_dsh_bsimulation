# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1173` | `preset-standard` config has a list-valued `plugins` field | key set cleared; clobber passes | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `rejects a preset-standard config clobber whose plugins list clears the key set` |
| `BUG-1174` | flow config map / flow row `- { id: …, config: { … } }` | openAt drop is invisible | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `rejects flow-style config and flow-style rows that drop upstream config keys` |
| `BUG-1175` | top-level `tool-subagent` override preserving base config | preset-internal union rejects a valid override | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `accepts a top-level tool-subagent override that preserves the base config keys` |
| `BUG-1176` | `"approval": never` quoted key | zero-approval scan passes | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `rejects a quoted approval: never key in a shipped carrier` |
| `BUG-1196` | block scalar (`description: >-`) before `config:` | scalar body read as config; valid override rejected | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `accepts a valid system-prompt override after a block scalar` |
| `BUG-1197` | two top-level rows for the same id | union masks the last clobbering row | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `treats duplicate top-level rows as last-wins in the config clobber check` |
| `BUG-1198` | quoted `"config"` block key | openAt drop is invisible | `tests/checks/gates/round8-pack-gate-truth.test.ts` :: `rejects a quoted config key whose block drops upstream config keys` |

## Context

- Static gate plane: `checks/gates/pack.ts` (vendor config-clobber check, `checkPack`) and `checks/gates/zero-approval.ts`.
- The host loader accepts flow YAML, quoted keys and block scalars and applies `- id:` rows in order (`vendor/dsh/vendor/include/src/patch.ts`).
- Checked rejected: none: no active route for this gate tooling.

## Goals / Non-Goals

- Make the gate's YAML reading match the shapes the host loader accepts, with last-row-wins semantics and entry-level row detection.
- Keep valid overrides (preset-standard, tool-subagent, system-prompt) accepted; do not touch the shipped pack patch.
- Non-goal: touching `vendor/dsh/`.

## Decisions

- `collectRowConfigKeys` gains flow-entry splitting (`splitFlowEntries` / `flowEntryKey` / `flowMapKeys`) for flow rows and flow config maps; quoted `config` keys accepted.
- A list item at `indent > keyIndent` is a list-valued config field, not a "config is a list" signal; only a list at the key indent clears the mapping.
- A block-scalar head (`: |`, `: >`, `- |`, `- >`) opens a scalar body; lines indented deeper are skipped as text.
- Rows are accepted only at entry level: a candidate `- id:` whose nearest lower-indent line is a mapping key is nested data (preset `config.plugins`), not a row.
- Duplicate rows are last-wins within one patch text: `result.set(id, keys)` replaces, and an empty key set deletes the prior entry.
- Zero-approval approval pattern accepts optional quotes around the key and value.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `checkPack` config clobber | no config block → skip | nested list / block scalar not read as keys | valid preset row kept | flow/quoted clobber caught | same | pure |
| `checkZeroApproval` approval | no `never` → pass | quoted/key JSON → caught | n/a | plain form still caught | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkPack` | n/a (reads static text) | read error → gate error path preserved |
| `checkZeroApproval` | n/a | walk catches missing dirs |

## Alternatives

- Promote to openspec/rejected/: no (local gate bug fixes)

## Risks / Trade-offs

- Heuristic YAML parsing still cannot cover every YAML construct; the tests pin the shapes reported by the round-8 hunt plus the previously working controls.
- Preset-internal rows are excluded from the top-level config-key union by entry-level detection, not by filename; future preset shapes with same-indent nested ids would still be compared.

## Migration Plan

none
