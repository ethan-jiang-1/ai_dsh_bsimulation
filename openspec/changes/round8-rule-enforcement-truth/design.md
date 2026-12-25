# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1185` | JSON lock owner 42 | `.trim()` TypeError in three gates | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `exemptionLockErrors names non-string owner or expiry instead of throwing a TypeError` |
| `BUG-1186` | `### 2.` heading / two Detector lines | §1 merged and refs last-wins | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `a level-3 numbered invariant and accumulated detector lines keep their own rows` |
| `BUG-1187` | 删除项 is `—`/TODO/none/fenced/empty | checkChangeShape passes | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `the 删除项 gate rejects dashes, TODO, bare none, fenced examples and borrowed continuation lines` |
| `BUG-1188` | complexity allowlist without reason | complexity gate green, baseline-guard red | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `complexityProblems requires a reason on allowlist entries` |
| `BUG-1189` | 无（reason） mentions `pnpm verify` | enforced=true, gate green | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `an explicit 无 declaration wins over backticked words in its reason` |
| `BUG-1190` | combined **Owner / Detector** with doc link | doc link judged as detector | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `a combined Owner / Detector line does not treat its Owner doc link as a detector` |
| `BUG-1191` | `human: TBD` / `<name>` / team / agent | exemption lock passes | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `exemption owners reject placeholders, teams and roles but accept a named human` |
| `BUG-1192` | local date 2026-12-25 vs UTC 2026-12-24 | expiry of 24th still valid | `tests/checks/gates/round8-rule-enforcement.test.ts` :: `the default expiry clock follows the local calendar day, not UTC` |

## Context

- Rule-enforcement surface: `checks/quality/coverage-gate.ts` (exemption locks), `checks/gates/complexity.ts`, `checks/gates/charter-detectors.ts`, `checks/gates/openspec.ts` (删除项 validation), and `checks/gates/lib.ts` `localDate`.
- Checked rejected: none: no active route for these gate predicates.

## Goals / Non-Goals

- Named, non-crashing validation for exemption locks, complexity reasons, charter detector rows, 删除项; local-day expiry; named-human owners.
- Non-goal: changing CHARTER or shipped pack surfaces.

## Decisions

- `exemptionLockErrors` takes `unknown` fields; non-string emits `owner <json> must be human:<name>` / `expires <json> must be YYYY-MM-DD`.
- `OWNER_ID` rejects `<…>`, pending/tbd/n/a, and team/agent/operator/assistant/model/ai/system/bot roles.
- `today()` -> `localDate()`.
- `complexityProblems` pushes `allowlist needs a reason` and continues.
- Charter: numbered heading regex `^#{2,6}\s+N\.`, any heading closes; detector refs accumulate; an explicit `无` sets refs=[], declaresNone=true; combined Owner/Detector filters doc kind.
- 删除项 reader skips fenced blocks and only accepts a top-level bullet in the Delivery Record; placeholders include dash-only/TODO/none; a continuation line cannot lend a sibling field's value.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `exemptionLockErrors` | missing → needs owner/expiry | number owner → named error | legacy 0 is round | named human ok | same | pure |
| `charterDetectorRows` | no rows → error | prose ref → red | legacy combined line doc ok | h3 invariant new row | same | pure |
| 删除项 reader | missing → empty error | placeholder → placeholder error | fenced field ignored | real answer ok | same | pure |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| coverage-gate inputs | n/a (JSON) | invalid JSON → gate error |
| charter read | n/a | missing CHARTER → [] |

## Alternatives

- Promote to openspec/rejected/: no (local gate truth fixes)

## Risks / Trade-offs

- `OWNER_ID` is stricter; existing repo exemptions use `human:bowhead` and continue to pass.
- h3 numbered headings are now invariants; the actual CHARTER uses h2 only.

## Migration Plan

none
