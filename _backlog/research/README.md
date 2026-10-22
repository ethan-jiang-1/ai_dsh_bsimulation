# research — active research programs

Non-authoritative. Research explains, challenges, or prepares an issue; it never
authorizes implementation. Current behavior lives in `openspec/specs/`, and a
decision lives in a change `design.md` or `docs/decisions.md`.

## Contract

- **Single-topic evidence** lives in `evidence/` only while it has an active
  consumer; a landed observation moves to `_backlog/_archive/research/evidence/`.
- **Dated review snapshots** live in `reviews/` only while they are the current
  review; once their landing work closes, they move to
  `_backlog/_archive/research/reviews/`.
- **Multi-file research** goes in `programs/<topic>/`: one `README.md` for the
  question and index, plus analysis files and (optionally) `candidates/` for
  issue drafts. A program is how we think before we promote anything.
- **Naming:** `YYYY-MM-DD-<slug>.md`; program dirs are kebab-case.
- **Frontmatter for new evidence, reviews, and program notes:** `topic: <short
  topic>` and `intent: <one line>`; no `status` field. A promoted issue keeps the
  issue header, not this frontmatter.
- **Every active file is indexed below** with its consumer. A program's README
  indexes its own files; this page links the program, not every file inside it.
- **Lifecycle:** when the last consumer closes, `git mv` the material to
  `_backlog/_archive/research/`, preserving its relative topic path and body.
  A program's `candidates/` files are **not issues**: only after review is one
  promoted with `git mv` to `_backlog/issues/`, keeping the same body and
  removing the research-candidate banner.

## Active programs

- [BizSim-on-DSH vs the old Harness](programs/bizsim-harness-gap/README.md) —
  the systematic gap inventory, project-goal review, and the eleven issues
  promoted from it (ten technical + one product-scope decision), plus the
  [sequencing note](programs/bizsim-harness-gap/sequencing.md). The program is
  still active for landing evidence; the issues live in `_backlog/issues/` and
  are not part of this research pool.

## Archived

Landed evidence (L1/L2/BP/G7/G8/HITL) and the 2026-10-22 fresh-agent review have
moved to [`_backlog/_archive/research/`](../_archive/research/). The archive is
history; do not read it before the current contracts. `docs/evaluation.md` and
`docs/decisions.md` keep direct links to the specific evidence they cite.

## See also

- The backlog rules: [_backlog README](../README.md)
- The archive contract: [_archive README](../_archive/README.md)
- The invariant index: [CHARTER](../../CHARTER.md)
- Where facts live: [00-index](../../docs/00-index.md)
