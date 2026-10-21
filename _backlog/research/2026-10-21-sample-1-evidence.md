# Fixture BP slice evidence — H0 → Basis → Assessment

- date: 2026-10-21
- kind: **controlled observation**, not a keyless regression gate
- BP: `tests/fixtures/bp/sample.md` (Nordic Desk)
- run: `runs/sample-1` (gitignored)
- session: `session-<redacted>`
- driver: headless `probes/session/follow-probe.mjs` (`session/follow`)

## Turns

1. **H0 + Basis** — supplied H0 answers, no `ask_user_question`.
   - `DEC-001` frame_run confirmed.
   - 24 `B-*` rows: 12 usable, 7 conditional, 5 missing.
   - decisions: `advance framed`, `advance basis`; `bsim check --gate basis` PASS.
2. **Assessment** — same session, bounded single-Lead slice.
   - scenarios: base/upside/downside with drivers, triggers, owners.
   - work: market/finance/ops/red-team.
   - assessment: core conclusion, basis summary, scenario table, D-IDs,
     red-team, panel section (explicitly "no panel run"), human decisions.
   - decisions: `advance simulated`, `advance reviewed`.
   - state phase: `reviewed`, status `human_review_needed`.

## Gates

```text
PASS structure
PASS basis
PASS assessment
PASS trace
```

`bsim session` linked the DSH session, `bsim feedback` recorded the slice, and
`bsim trace --write` produced the derived `TRACE.md`.

## What the slice found

- **Good:** the model produced a staffable Basis with explicit gaps and
  sensitivities, a coherent scenario model, and an assessment that answers a
  narrower question ("capped pilot") rather than overclaiming a full launch.
- **Bug found and fixed:** `bsim init` did not copy `AGENTS.md`/`NODES.md` into
  the run root, so the Lead had to hunt the pack workspace. Fixed in `41194b9`
  by copying all four manual files and requiring them in the structure gate.
- **Environment:** this macOS host's Seatbelt bash backend fails closed. The
  slice used `dev/overlays/dev-fullaccess.yml` (new sessions default to
  `danger-full-access`). This is dev-only and must not be used for a real BP.
- **State:** `basis_digest` is null on this run because it predates the
  `advance -> simulated` digest fix. New runs compute it; the contract is
  covered by `tests/cli.test.mjs`.

## Limits

- Single Lead; no panel, no PEV, no H1 human answer. `reviewed` is H1-ready,
  not a human-reviewed conclusion.
- Controlled observation with a real model and local credentials; not a
  keyless gate and not a release claim.
