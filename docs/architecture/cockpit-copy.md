# Cockpit copy (Chinese prose, English identifiers)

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
   renders the key itself — that is a bug, not a fallback. A new string lands in
   both dictionaries in the same change; the client contract test fails a
   one-sided key, a `tr` reference with no key, or a CJK literal outside the zh
   dictionary (the self-described language names are the exception).
6. **The product name does not translate.** `BizSim` is the same in `zh` and
   `en`; the expanded sidebar adds a purpose label in Chinese (`商业推演 · BizSim`)
   and reads `BizSim` in English. The Lead subtitle previews the route once,
   without a second roadmap row. A page label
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
   [`reference/COMMUNICATION.md`](../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md);
   the presets carry the rule, the reference carries the shape.
10. **Process stages use seven words.** `完成 / 进行中 / 返工 / 阻塞 / 待走 / 未走 /
    不适用`; the main list never shows `PASS`/`FAIL` or a gate name. Gate codes,
    attempts, and raw rows live under `技术明细` / `Technical detail`.
11. **The reliability line is three clauses.** Evidence coverage, independent
    review seats, and the latest validation, separated by `·`; no score and no
    weighting, and a missing segment says `未统计` / `未执行` rather than a guess.
12. **Peer tone, zero patronizing, taboo, colloquial, or internal jargon.**
    Address commercial decision-makers as peers (`你`/`您`/`you`) in calm,
    factual executive prose. Never use patronizing labels (`小老板`),
    commercial taboos or death/violence metaphors (`验尸`, `解剖`, `死穴`,
    `杀伤`, `最致命`, `活下来`, `翻车`, `吞钱`), flippant or provocative
    colloquialisms (`闯过`, `硬核`, `端上`, `拍脑袋`, `脑补`, `侃侃而谈`,
    `底牌`, `糊涂账`, `挂黄牌`, `拆台`, `挑刺`, `挑衅`, `和稀泥`,
    `折中废话`, `落锤`, `家底`, `读不了`), roleplay/internal design jargon
    (`幕僚接待台`, `活体示范`, `探索型 BP`, `透明因果算账`, `重跑血缘`), or
    dismissive comparison copy (`糊弄`).

## Adding a string

1. Add the key to `packages/bizsim-pack/src/client/contract/dictionaries-zh.ts` and
   `packages/bizsim-pack/src/client/contract/dictionaries-en.ts` in the same edit; both
   values are real copy, never a key echo.
2. Read it with `tr(t, 'key')` (or `t('key')`); never write the text directly in
   a component.
3. Run `pnpm build:client` and
   `pnpm exec vitest run --config vitest.config.ts --project client tests/contracts/cockpit-client.spec.ts`.
   A one-sided key, a `tr` reference with no key, or a CJK literal outside the zh
   dictionary fails.

A language name (`中文`/`English`) is self-described and keeps its own spelling
in both dictionaries; it is the one allowed CJK value in the `en` dictionary.
The rule is read from this page, the CHARTER invariant, the AGENTS rule line,
and the client README how-to — four carriers, one owner; do not add a fifth.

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
| Assessment verdict | 评估结论 | Assessment verdict | structured assessment call (`DECISION.json`), distinct from FINAL brief |
| Judgment id | `D-*` | `D-*` | identifier |
| Basis id | `B-*` | `B-*` | identifier |
| Decision id | `DEC-*` | `DEC-*` | identifier |
| Run / schema | `run` / `schema` | `run` / `schema` | artifact/protocol words |
| Cases tab | 案件 | Cases | translate the page label; the cockpit tab stays `BizSim` |
| Product | `BizSim` | `BizSim` | product name |

## Tests

- `tests/contracts/locale-default.spec.ts` pins the bundle default and the
  no-forced-locale rule.
- `tests/contracts/cockpit-client.spec.ts` captures both dictionaries and
  asserts key parity, every static `tr`/`t` key, no CJK literal outside the zh
  dictionary, and `FINAL`, `D-ID`/`DEC`, and the Chinese prose examples.
- A one-sided key, a `tr` reference with no key, or a CJK literal outside the zh
  dictionary is a test failure; a fully literal English string is a review rule.
  A deliberately English identifier is not a failure.
- `tests/contracts/executive-language.spec.ts` pins the case-language preset
  rule and both the Chinese and English five-line/card templates.

## See also

- The cockpit surfaces: [cockpit](cockpit.md)
- The locale default & polite-guest rule: [host-boundary spec](../../openspec/specs/platform/host-boundary/spec.md) · [R-005](../../openspec/rejected/platform.md#r-005)
- The bundle tests: [cockpit-client.spec.ts](../../tests/contracts/cockpit-client.spec.ts)
