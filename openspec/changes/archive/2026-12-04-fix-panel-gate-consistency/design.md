# Design: fix-panel-gate-consistency

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-463` | 3 seats split between `support`/`strong_support` or `oppose`/`strong_oppose` | Chair forced to declare `mixed/split` and dissent | `tests/lib/gates/gates.spec.mjs :: checkPanel treats same-polarity support and strong_support or oppose and strong_oppose as unanimous while requiring split on cross-polarity` |
| `BUG-464` | Unanimous oppose `PANEL.md` writes `没有任何席位支持该方案` / `无一支持` | Fixed-length lookbehind fires false contradiction | `tests/lib/gates/gates.spec.mjs :: checkPanel accepts negated Chinese support phrases in unanimous oppose consensus while rejecting real contradictions` |

## Context

Deterministic expert-panel gate (`packages/bizsim-pack/src/lib/gates/panel.mjs`). Conforms to `artifacts/expert-panel::The chair preserves dissent`.

## Goals / Non-Goals

- Goals: Classify unanimity by `panelVerdictClass` polarity (`support`, `conditional`, `oppose`) and evaluate Chinese oppose contradictions per clause via `hasUnnegatedChineseSupport` (`ZH_CLAUSE_SPLIT`), ignoring support terms negated earlier inside that clause without letting non-negating prefixes (`无条件`, `非常`, `未来`, `毫无疑问`, `反对`) bypass contradiction detection.
- Non-Goals: Full NLP parsing or relaxing real cross-camp contradictions (`support` + `conditional`, or `"全部反对，仅某席位支持"`).

## Decisions

1. In `checkChairConsistency`: compute `buckets = [...new Set(values.map(panelVerdictClass))]`. When `buckets.length === 1 && buckets[0] !== 'other'`, check `matchesUnanimousVerdict(consensus, values.length === 1 ? values[0] : buckets[0])` and return without requiring split/dissent.
2. Split `consensus` on `ZH_CLAUSE_SPLIT` (`[，,。；;：:（）()、.!！\n—]+|(?=(?:但|不过|然而|只是|唯独|却|而))`) inside `hasUnnegatedChineseSupport(consensus)` for `oppose`/`strong_oppose`, requiring explicit `ZH_CLAUSE_NEGATION` or `ZH_IMMEDIATE_NEGATION` before `支持|赞成|通过|同意`.

## Alternatives

- Enumerating every fixed Chinese quantifier string (`没有任何席位`, `无一`, `没有一席`, ...): brittle and unbounded; clause-bounded negation handles all quantifiers uniformly.

## Risks / Trade-offs

- Clause splitting keeps existing negation behavior for short contrasts intact (`"反对，但财务支持"` splits cleanly onto `"但财务支持"` and rejects).

## Migration Plan

`none`
