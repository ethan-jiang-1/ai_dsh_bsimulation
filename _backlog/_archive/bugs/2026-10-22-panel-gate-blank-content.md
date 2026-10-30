# Bug: the panel gate passes an unfilled brief and empty verdict content

> 立卡: 2026-10-22 | 状态: 已修 | 类型: Bug | 严重级别: 中 | 毕业门: 已过 | 可关闭: 否

## 症状

`bsim check --gate panel` accepts `panel/brief.md` that is the untouched init
scaffold (every `- Run:` / `- Decision question:` line still empty) and verdict
JSON whose required keys exist but whose arrays are all empty. The gate checks
existence and key presence only (`src/lib/gates/panel.mjs:9-27`). A run can
therefore reach `reviewed` with a panel that was never briefed and verdicts that
carry no content — "ran" without "did it right".

## 根因

The gate was built to prove *presence*, matching the spec's scenario text
("three verdict files carry every required key"), while the spec's requirement
("The brief SHALL freeze the Basis and scenario inputs") has no enforcement at
all. Same family as the PEV `fail`-verdict gap fixed by
`pev-gate-requires-pass`.

## 复现

1. `bsim init <run> --bp tests/fixtures/bp/sample.md --type stress_test`
2. write `panel/RUBRIC.md`, `panel/PANEL.md`, and three verdict JSONs whose
   `top_strengths`/`top_risks`/`must_answer`/`basis_refs` are `[]`, with
   `verdict: ""`.
3. `bsim check <run> --gate panel` → PASS, though the brief is the blank
   scaffold and no verdict says anything.

Found by the fresh-agent sweep, dimension 6, finding 7
(`_backlog/_archive/research/2026-10-22-fresh-agent-sweep/2026-10-22-fresh-agent-sweep.md`).

## 修好判据

- The panel gate fails when any `- <label>:` line in `panel/brief.md` has an
  empty value (the untouched scaffold fails; a filled brief passes).
- The panel gate fails when a verdict's `top_strengths`, `top_risks`,
  `must_answer`, or `basis_refs` is an empty array, or `verdict` is empty, or
  `confidence` is not a finite number. `kill_criteria` may legitimately be
  empty — a lens may find none; forcing filler would be dishonest.
- Red tests first (blank brief, empty-array verdict, empty verdict string,
  non-numeric confidence); the existing filled-verdict tests keep passing.
- The `expert-panel` spec gains the enforcement scenarios; spec-trace updated.

## 修复关联

- change: `2026-10-22-panel-gate-content`

## Change map

- change_count: 1
- changes: 2026-10-22-panel-gate-content
- why_this_many: one gate contract in one capability (`expert-panel`), one
  landing, red tests in the existing artifact-gates suite
- not_split_because: brief and verdict checks are the same "structure gate must
  reject blank content" contract; splitting would land two half-enforcements
- landing_order: 1/1

## 落地关联

- change: 2026-10-22-panel-gate-content (2026-10-22, applied)
