# 45 — Cockpit copy (Chinese prose, English identifiers)

> Read when: changing user-facing copy or a `bizsim` dictionary.

The cockpit is Chinese-first, English-selectable, and mixed by design: the
prose is translated; the identifiers that audits, files, and searches depend on
stay in English. This page is the one owner of that boundary.

## Rules

1. **Translate the experience.** Actions, states, help, errors, recovery copy,
   concept labels (`判断`, `置信度`, `关键点`, `反方`, `缺口`, `你的决定`), and
   user-facing enum values (`go` → `进入`, `no_go` → `不进入`, `medium` → `中`)
   are Chinese in `zh`.
2. **Keep identifiers English.** Do not translate `BizSim`, `DSH`, `FINAL`,
   `DECISION.json`, `D-*`, `B-*`, `SRC-*`, `DEC-*`, `PEV`, `run`, `schema`,
   role/lens names (`CFO`/`CMO`/`Ops`), file paths, or hashes.
3. **No raw codes in the hero.** `H1`/`H2`, `PEV-C`, `FM-*`, `DP-*`, and schema
   version are audit language; the hero uses user words, the audit links keep
   the codes.
4. **Numbers carry units and periods.** A computed number carries its formula
   and inputs (`break-even ≈ 279 studios ((45,000 + 8,000) / 190.24)`).
5. **Both dictionaries are complete and have the same keys.** A missing key
   renders the key itself — that is a bug, not a fallback.
6. **The product name does not translate.** `BizSim` is the same in `zh` and
   `en`; the brand row and the product's own tab label use it. A page label
   that is prose still translates: the cases page is `案件` in `zh`, `Cases` in
   `en`.
7. **Time is relative and localized.** A timestamp renders as locale-aware
   relative copy (`前天`, `2 days ago`, `18 小时前`); the raw ISO stays on the
   element's `title` so an audit reader can still copy it exactly.
8. **State is worded, not colored.** Recommendation, confidence, phase, and
   readiness always carry a word (or a word plus a meter); color is never the
   only signal.
9. **The model prose follows the same boundary.** Panel verdicts, crux reasons,
   gap impacts, and the five-line phase brief are user-facing prose: Chinese,
   with identifiers and enums English. The case-level template lives in
   [`reference/COMMUNICATION.md`](../../packages/bizsim-pack/workspace/templates/run/reference/COMMUNICATION.md);
   the presets carry the rule, the reference carries the shape.
10. **Process stages use seven words.** `完成 / 进行中 / 返工 / 阻塞 / 待走 / 未走 /
    不适用`; the main list never shows `PASS`/`FAIL` or a gate name. Gate codes,
    attempts, and raw rows live under `技术明细` / `Technical detail`.
11. **The reliability line is three clauses.** Evidence coverage, independent
    review seats, and the latest validation, separated by `·`; no score and no
    weighting, and a missing segment says `未统计` / `未跑` rather than a guess.

## Boundary table

| Copy | `zh` | `en` | Rule |
|---|---|---|---|
| The call | 我的判断 | The call | translate |
| Crux | 关键点 | The crux | translate |
| Your decision | 你的决定 | Your decision | translate |
| Evidence | 证据 | Evidence | translate |
| Recorded | 已记录 | Recorded | translate |
| No-go | 不进入 | No-go | translate the enum, not a code |
| FINAL link | `FINAL` | `FINAL` | identifier |
| Decision source | `DECISION.json` | `DECISION.json` | identifier |
| Judgment id | `D-*` | `D-*` | identifier |
| Basis id | `B-*` | `B-*` | identifier |
| Decision id | `DEC-*` | `DEC-*` | identifier |
| Run / schema | `run` / `schema` | `run` / `schema` | artifact/protocol words |
| Cases tab | 案件 | Cases | translate the page label; the cockpit tab stays `BizSim` |
| Product | `BizSim` | `BizSim` | product name |

## Tests

- `tests/contracts/locale-default.test.mjs` pins the bundle default and the
  no-forced-locale rule.
- `tests/contracts/cockpit-client.test.mjs` captures both dictionaries and
  asserts key parity plus `FINAL`, `D-ID`/`DEC`, and the Chinese prose examples.
- A missing translation is a test failure when it breaks key parity; a
  deliberately English identifier is not.
- `tests/contracts/executive-language.test.mjs` pins the preset output rule and
  the five-line brief + three-card reference.

## See also

- The cockpit surfaces: [40-cockpit](40-cockpit.md)
- The locale default: [D42](../decisions.md)
- The bundle tests: [cockpit-client.test.mjs](../../tests/contracts/cockpit-client.test.mjs)
