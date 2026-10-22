# research — evidence, reviews, and research programs

Non-authoritative. Research explains, challenges, or prepares an issue; it never
authorizes implementation. Current behavior lives in `openspec/specs/`, and a
decision lives in a change `design.md` or `docs/decisions.md`.

## Contract

- **Single-topic evidence** goes in `evidence/`: one observation, one experiment,
  one audit, or one comparison. It may be consumed by one or more cards.
- **Dated review snapshots** go in `reviews/`: a review of the repo at a point in
  time. It is history; do not append landing progress to it.
- **Multi-file research** goes in `programs/<topic>/`: one `README.md` for the
  question and index, plus analysis files and (optionally) `candidates/` for
  issue drafts. A program is how we think before we promote anything.
- **Naming:** `YYYY-MM-DD-<slug>.md`; program dirs are kebab-case.
- **Frontmatter for new evidence, reviews, and program notes:** `topic: <short
  topic>` and `intent: <one line>`; no `status` field. Older material may omit it
  until it is touched. A promoted issue keeps the issue header, not this
  frontmatter.
- **Every file is indexed below** with its consumer. A program's README indexes
  its own files; this page links the program, not every file inside it.
- **Lifecycle:** when the last consumer closes, `git mv` the material to
  `_backlog/_archive/research/`, preserving its relative topic path and body.
  A program's `candidates/` files are **not issues**: only after review is one
  promoted with `git mv` to `_backlog/issues/`, keeping the same body and
  removing the research-candidate banner.

## Index

### evidence

- [sample-1 evidence](evidence/2026-10-21-sample-1-evidence.md) — the fixture
  BP slice; consumer: [evaluation L3/L4](../../docs/evaluation.md).
- [L1 headless follow](evidence/2026-10-21-l1-headless-follow-evidence.md) —
  a real session without a page; consumer: evaluation L1.
- [L1 UI turn](evidence/2026-10-21-l1-ui-turn-evidence.md) — a real page turn;
  consumer: evaluation L1.
- [L2 install](evidence/2026-10-21-l2-install-evidence.md) — tarball into a
  clean profile; consumer: evaluation L2.
- [G7 decision closeout](evidence/2026-10-22-g7-decision-closeout-evidence.md) —
  why `sample-1` is historical; consumer: evaluation L4.
- [G8 Agent Team partial](evidence/2026-10-22-g8-agent-team-partial.md) —
  team evidence that is not a full run; consumer: decisions D4.
- [Headless HITL](evidence/2026-10-22-headless-hitl-evidence.md) — operator
  answer file; consumer: decisions D11.

### reviews

- [Fresh-agent sweep](reviews/2026-10-22-fresh-agent-sweep.md) — the
  seven-dimension review that led to the cleaning changes; consumer:
  [00-index history](../../docs/00-index.md). Corrections are at the bottom.

### programs

- [BizSim-on-DSH vs the old Harness](programs/bizsim-harness-gap/README.md) —
  the systematic gap inventory, project-goal review, and eleven candidates (ten technical + one product-scope decision).
  This is the active research program; it is not an issue queue.

## See also

- The backlog rules: [_backlog README](../README.md)
- The invariant index: [CHARTER](../../CHARTER.md)
- Where facts live: [00-index](../../docs/00-index.md)
