# T-004 — a real-BP decision review (v9)

- date: 2026-10-23 (Asia/Shanghai)
- kind: **evidence summary**, non-authoritative
- local run: `runs/<case>/` (gitignored)
- trigger: [T-004](../../../triggers.md)

## What was proved

A real BP could be taken through the full v9 `decision_review` path on the dev
home: H0 confirm, Basis approve (50 `B-*`; 35 usable, 12 missing, 3
conflicting), three analyst lenses + red team + a five-seat panel, PEV-A
iter-1/2 fail and iter-3 pass (zero CRITICAL, 10/10 hooks), H1 finalize, H2
adopt, and a `conditional_go` FINAL.

## Durable facts

- The confidence inversion (management estimates low, board targets high) was
  carried to H1 rather than smoothed; the digest guard became a product
  backlog item.
- The reduction path stayed conditional: no headcount tranche released before
  the named conditions.
- The exact BP, figures, panel verdicts, and decision text are local run data
  under `runs/`. Reproduce with a fresh BP and run bundle rather than copying a
  case into the repository.
