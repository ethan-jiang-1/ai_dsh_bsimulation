# G7 decision closeout evidence — sample-1

- date: 2026-10-21/22 (Asia/Shanghai)
- kind: **controlled observation**, not a real human decision
- run: `runs/sample-1` (gitignored), phase `closed`, status `accepted_working_view`
- session: `session-<redacted>`
- final: `runs/sample-1/deliverables/FINAL.md` (12 sections)

## Path

1. H1 route `candidates`, **operator-supplied** (`DEC-007`), not a real human
   review.
2. Independent critic wrote `work/red-team-review.md`.
3. Two candidates: C1 capped DACH pilot; C2 defer DACH 12 months.
4. Three independent panelists (`cfo`, `cmo`, `customer-ops`) wrote separate
   `panel/verdicts/*.json`; `panel/PANEL.md` preserves dissent. All three
   verdicts were `conditional`; none was a pass.
5. H2 selected C2 (`DEC-009`), again operator-supplied.
6. PEV-C:
   - iter-1 Validator `fail` on H-004/F-001: C1 trigger absent from C2.
   - C2 revised; a new independent Validator wrote iter-2 `pass` (H-001..H-006;
     F-101 MAJOR, F-102..F-105 MINOR).
   - `bsim check --gate pev` PASS; advanced to `validated`.
7. H2 adoption of C2 (`DEC-011`) with conditions, operator-supplied.
8. `FINAL.md` written; `bsim check --gate final` PASS; advanced `closed`;
   `bsim publish` PASS; `present` succeeded (`deliverables/presented` event with
   the FINAL path).

## Decision

Adopt **C2: defer DACH for 12 months and double down on the Nordics.** C1 is a
dated trigger only if external committed EUR 60k exists outside the EUR 600k
plan **and** observed DACH WTP is at least EUR 25/seat by m3.

The brief records the three panel conditionals, the panel dissent, the PEV-C
failure/repair, the eight adoption conditions, and the open gaps B-017/B-018/
B-021/B-020. It makes no observed DACH cycle or CAC claim.

## Verification

```text
bsim check --gate final  PASS
bsim check --gate full   PASS
bsim check --gate trace  PASS
phase: closed; status: accepted_working_view; revision 13
```

Keyless suite: 17 tests. L0: 8/8 gates. OpenSpec: 6/6 specs.

## Limits

- H0/H1/H2 are operator-supplied for the fixture slice; this is not a real
  human review or a real adoption.
- The panel returned three conditionals, not a pass; the brief says so.
- The run used the dev-only `dev/overlays/dev-fullaccess.yml` because this
  macOS host's Seatbelt backend fails closed. Never use it for a real BP.
- `basis_digest` is null on this run because it predates the digest fix. New
  runs compute it on `advance -> simulated`.
- The Lead spawned a critic, panelists, and a validator as subagents; this
  exercises independent subagent presets, not Agent Team teammate
  collaboration (`spawn_teammate`).
- The raw trace is the DSH session log; no session log was copied into the run
  bundle.

## Status 2026-10-22

This record predates the frozen-Basis digest fix. `runs/sample-1` now fails the
structure gate (`basis_digest` is null) and is flagged by
`node checks/audit/runs.mjs`. The delivery observation above stands; the
`bsim check --gate full PASS` line in the Verification block is superseded.
