# Issue: Contract and gate residuals after the 2026-10-22 sweep

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

The 2026-10-22 fresh-agent sweep fixed the mechanical defects (state race, init
residue, gate crashes, FINAL headings, panel hollow types, trace provenance,
feedback enums). The remaining defects are **semantic**: a spec requirement is
stronger than its detector, or a detector is greener than the artifact it
accepts. A green gate must mean the shape it names, or the spec must be narrowed
to the honest limit.

Expected: the two capabilities below match their specs and their negative tests;
a live run cannot pass a gate whose artifact violates the gate's own requirement.

## 当前情况

Verified on the current tree (2026-10-22, after the sweep):

- **Basis:** `gates/basis.mjs` requires only `basis_id` and `source_ref`; a row
  with blank role/status/use_mode/materiality/route passes. `runs/acme-ai-cost`
  has a second `B-*` conflict table (8 columns) that the gate never reads; the
  run is at `reviewed` with `PASS basis`.
- **Scenario:** the spec allows a base-only scenario with a stated reason; the
  gate unconditionally requires two rows. A base-only probe fails. No
  `derived_metric` / `formula_ref` check exists.
- **FINAL:** headings are now enforced, but the FINAL gate still does not require
  the `Human decision record` content or a non-empty `Open gaps` body.
- **Panel:** wrong types and an empty brief now fail, but the brief does not
  prove it froze Basis/scenarios before the verdicts; independence is prose in
  the skill only.
- **H2 / close:** `bsim decide` accepts any valid type at any phase; a
  `candidate_disposition` recorded at `intake` satisfies the FINAL gate. A
  `decide` after `publish` regresses `accepted_working_view` to
  `human_review_needed`.
- **PEV:** `validation_verdict: pass` inside an HTML comment passes; an
  unreadable `state.json` skips the candidate-lane check instead of failing.
- **Host boundary:** the gate catches only `vendor/dsh` imports, not unlisted
  `@deepseek-ai/*` packages or side-effect imports; the vendor gate does not
  compare the staged gitlink SHA to `MANIFEST#commit` or reject a dirty
  submodule.
- **Publish:** the host stores `present` paths as realpaths; publish compares
  `path.resolve` strings, so a run under a symlinked directory (`/var` on macOS)
  rejects a valid present record.
- **Trace/feedback owner:** `docs/design/70` owns the trace surface; there is no
  `run-protocol` requirement, so "specs win" cannot resolve a trace dispute.

## 未决问题

- For each item: narrow the spec to the detector, or strengthen the detector?
  Prefer strengthening where the requirement is observable and cheap; narrow
  only where the check would need a trusted external log (single-writer
  authorship) or a human judgment (dissent quality).
- Basis conflict rows: one canonical 12-column table, or a documented second
  conflict table with its own schema? The live `acme` run uses the latter.
- Base-only scenario: allow it with a required `no alternative` reason, or
  amend the spec to v1 "always base + one alternative"?
- H2 allowed phases: `reviewed` and `validated` only; should a `quick_review`
  record H2 at `reviewed` (current D12) and a `decision_review` at `validated`?

## 下一步

1. **[done, archived 2026-10-22]** `2026-10-22-gate-contract-run-protocol`:
   publish realpath, H2 phase/type guard, reject `decide` on a closed run, PEV
   anchored verdict + fail-closed state, trace requirement.
2. **[done, archived 2026-10-22]** `2026-10-22-gate-contract-artifacts`: Basis
   machine/row semantics and conflict register, derived-metric table, base-only
   reason.
3. **3/3 next** `2026-10-22-gate-contract-brief-panel`: FINAL human row/open
   gaps, panel brief freeze evidence.

Keep the changes at capability seams: protocol; Basis/scenario artifacts;
brief/panel artifacts. A single artifact change spanning all four capabilities
would be the over-broad change the method warns about.

## 方案与取舍

- Strengthening gates can make the two live runs red. That is correct: they
  should be fixed or closed with a recorded deviation, not hidden behind a green
  gate. Do not grandfather them silently.
- A tamper-evident external log for "exactly one writer" is out of scope; the
  spec should keep the CHARTER §2 limit instead of pretending the detector
  proves authorship.
- Do not add a third capability for this card: every item belongs to
  `run-protocol`, `simulation-basis`, `scenario-model`, `expert-panel`,
  `decision-brief`, or `host-boundary`.

## 验收标准

- Every item in 当前情况 has either (a) a negative test that goes red on the
  stated artifact, or (b) a narrowed spec sentence plus a `docs/spec-trace.md`
  row that names what the detector actually proves.
- `runs/acme-ai-cost --gate basis` and `runs/sample-2 --gate pev` are either
  green on repaired artifacts or red with actionable errors.
- `bsim publish` accepts a valid host present event under a symlinked run dir.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; no test claims a
  behavior it does not assert.

## Change map

- change_count: 3
- changes: `2026-10-22-gate-contract-run-protocol`, `2026-10-22-gate-contract-artifacts`, `2026-10-22-gate-contract-brief-panel`
- why_this_many: three capability seams with independent contracts and landing
  boundaries (state/protocol; Basis/scenario artifacts; brief/panel artifacts);
  each can land and be verified without the others
- not_split_because: splitting by file, test, or layer would create
  non-independent changes; merging all four capabilities would make one
  unreviewable content change
- landing_order: 1/3 `2026-10-22-gate-contract-run-protocol`; 2/3
  `2026-10-22-gate-contract-artifacts`; 3/3
  `2026-10-22-gate-contract-brief-panel`

## 落地关联

- change: `2026-10-22-gate-contract-brief-panel` (archived 2026-10-22)
  `2026-10-22-gate-contract-artifacts` (archived 2026-10-22, 2/3);
  `2026-10-22-gate-contract-brief-panel` (planned, 3/3)
