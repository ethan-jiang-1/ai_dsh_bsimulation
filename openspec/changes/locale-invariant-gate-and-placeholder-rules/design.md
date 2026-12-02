# Design: locale-invariant-gate-and-placeholder-rules

## Context

BizSim defaults to `language=zh`, yet seven artifact gates accumulated ad-hoc English-only or unanchored regexes. That caused both false negatives (`待定`, `TBD.`, English `"no split"` unanimity, nonexistent CJK evidence files slipping past gates) and false positives (Chinese unanimous consensus, Chinese `support+conditional` splits, CJK `source_ref` delimiters, Chinese PEV `## Next`, concrete English prose with `pending` / `as needed`, and fenced `TBD` examples rejected).

## Goals / Non-Goals

- **Goals:**
  - Single-owner `document.mjs::isPlaceholderText(value)` shared by `frame`, `posture`, `panel`, `plan`, `brief-core`, and `final`.
  - Bilingual (`zh` + `en`) symmetry across `panel` unanimous/split/false-unanimity checks, `plan` `unknown`/`未知` owner+route checks, `pev` non-pass `## Next` action checks, `sources` CJK/backtick delimiters, and `document.mjs::LABELED_LINE` full-width colons.
  - Unicode/CJK filename matching and unfenced `TBD`/`TODO` scanning in `gates/final.mjs`.
  - Permanent F4 bilingual metamorphic oracle suite (`tests/lib/gates/bilingual-gates.spec.mjs`).
- **Non-Goals:**
  - Changing the pinned export surface of the 7 modules in `tests/contracts/module-surface.spec.mjs`.
  - Altering numeric/calculator parsing or undecided currency/sign rules (handled in C5b / user-ruled issue).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-341` | Unanimous panel verdicts with Chinese `## Consensus` | Rejected for lacking English verdict token | `tests/lib/gates/bilingual-gates.spec.mjs :: panel unanimous verdict passes symmetrically in English and Chinese while rejecting contradictory consensus` |
| `BUG-342` | `待定` / `待定。` / `待补充` / `TBD.` in frame, posture, panel, final | Bypassed English-only placeholder regexes | `tests/lib/gates/bilingual-gates.spec.mjs :: placeholder detection catches Chinese 待定 and punctuated TBD across frame, posture, panel, and final` |
| `BUG-417` | Concrete English prose with `pending`/`as needed`; bilingual `unknown`/`未知` + full-width `：` | Valid prose falsely rejected; bare `未知` bypassed | `tests/lib/gates/bilingual-gates.spec.mjs :: brief and plan gates accept concrete English prose containing pending or as needed and bilingual unknown owner/route` |
| `BUG-418` | `source_ref` with `、` `，` `；` or backticks | `sources` rejected refs `basis` accepted | `tests/lib/gates/bilingual-gates.spec.mjs :: sources gate resolves SRC-* refs across CJK delimiters and backticks identically to basis gate` |
| `BUG-419` | English `"no split"` unanimity, Chinese `support+conditional`, multi-line Consensus, full-width colon in `brief.md` | Split asymmetry, truncation, colon rejection | `tests/lib/gates/bilingual-gates.spec.mjs :: panel gate rejects English false unanimity, accepts Chinese support+conditional split, multi-line Consensus, and full-width colon in brief.md` |
| `BUG-420` | Non-pass PEV `DISPOSITION.md ## Next` in Chinese | Required English `repair\|escalate\|block\|human_review` | `tests/lib/gates/bilingual-gates.spec.mjs :: non-pass PEV DISPOSITION.md Next accepts equivalent Chinese repair, escalate, block, and human review phrasing` |
| `BUG-424` | CJK filenames in `FINAL.md ## Evidence map`; `TBD` inside code fences | Missing CJK file passed; fenced `TBD` failed | `tests/lib/gates/bilingual-gates.spec.mjs :: final gate validates CJK evidence filenames and ignores TBD/TODO inside fenced code blocks` |

1. **Single-owner `isPlaceholderText` in `document.mjs`**: Strips trailing ASCII/CJK punctuation (`[.!?;,。！？；，…]+$`) before matching bare English/Chinese placeholder tokens (`tbd`, `todo`, `tba`, `pending`, `n/a`, `as needed`, `not set`, `placeholder`, `...`, `-`, `—`, `–`, `<...>`, `待定`, `待补充`, `待填写`, `待确认`, `待完善`, `待定稿`, `待补`, `未填写`, `未定`, `占位`, `占位符`). Normal prose containing `pending` or `as needed` is never falsely matched; explicit `TBD`/`TODO` remains rejected inline where appropriate (`brief-core`, `plan`, unfenced `final`). Note: `none` is intentionally excluded so `## Open gaps: none` and `## Dissent: none` keep passing.
2. **Bilingual `panel` consistency (`gates/panel.mjs`)**: `reportContent` joins all lines returned by `sectionContentLines` instead of truncating at `[0]`; `UNANIMOUS_AGREEMENT` matches positive bilingual terms while rejecting contradictory terms for each of the 5 `PANEL_VERDICTS`; `FALSE_UNANIMITY` adds English negated-split/unanimous phrases; `SPLIT_CONSENSUS` adds Chinese `支持` + `有条件` and multi-line `[\s\S]*`.
3. **Full-width colon & CJK delimiters (`document.mjs`, `gates/sources.mjs`, `gates/plan.mjs`)**: `LABELED_LINE` accepts `:` or `：`; `sources.mjs::tokens` strips backticks and splits on `/[,;、，；\s]+/`; `plan.mjs` enforces `owner`/`负责人` + `route`/`路径` with `:` or `：` on both `unknown` and `未知`.
4. **Unicode evidence files & unfenced `TBD` (`gates/final.mjs`)**: `EVIDENCE_FILE` matches non-delimiter Unicode path tokens ending in known artifact extensions, and `TBD`/`TODO` runs over `unfencedText(parseDocument(text))`.

## Alternatives

- **Adding a separate `placeholder.mjs` module:** Rejected in favor of placing `isPlaceholderText` in `document.mjs` (the existing artifact-grammar owner already imported by the gates), avoiding module-map sprawl while preserving a single source of truth.

## Risks / Trade-offs

- Bilingual keyword tables for `panel` and `pev` remain heuristic over free-text Markdown sections; keeping explicit contradiction guards in `UNANIMOUS_AGREEMENT` and `FALSE_UNANIMITY` prevents false-unanimity regressions while guaranteeing `zh`/`en` parity.
