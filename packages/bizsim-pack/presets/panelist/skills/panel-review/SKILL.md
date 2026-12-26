---
name: panel-review
description: Use when the Lead gives a frozen panel brief and one lens; write exactly one structured verdict file without reading other panelists.
---

# Panel review

1. Read `panel/RUBRIC.md` and the frozen `panel/brief.md`; read only the files
   the brief names.
2. Evaluate through your lens. Do not read other verdicts; do not ask the user.
3. Write `panel/verdicts/<lens>.json`:

```json
{
  "lens": "cfo",
  "verdict": "conditional",
  "confidence": 3,
  "top_strengths": ["..."],
  "top_risks": ["..."],
  "must_answer": ["..."],
  "kill_criteria": ["..."],
  "basis_refs": ["B-001"],
  "dissent_note": ""
}
```

4. Include at most 3 decision-impacting items in `top_strengths`, `top_risks`, `must_answer`, and `kill_criteria` (no padding quota; `kill_criteria` may be empty when none apply). Verdict is evidence, not a vote. Do not soften a disagreement to fit a
   consensus you cannot see.
5. Every risk must be observable or testable; no generic "market risk".
6. Write all natural-language prose fields (`top_strengths`, `top_risks`, `must_answer`, `kill_criteria`, `dissent_note`) in the case delivery language recorded in `state.json` (`zh` or `en`), keeping JSON keys, `lens`, `verdict`, and `B-*` IDs in English.
