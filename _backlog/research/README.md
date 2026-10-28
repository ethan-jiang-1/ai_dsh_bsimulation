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

## Active evidence

- [Cockpit v1 evidence](evidence/2026-10-23-cockpit-v1/README.md) — consumer: [Cockpit v2 issue](../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md).
- [Cockpit shell live check](evidence/2026-10-25-cockpit-shell/README.md) — consumer: [BUG-001](../_archive/bugs/2026-10-24-cockpit-tab-body-loses-content.md).
- [Cases tab title live check](evidence/2026-10-25-cases-tab-title/README.md) — consumer: [BUG-002](../_archive/bugs/2026-10-24-cockpit-cases-title-not-localized.md).
- [Cockpit surface live check](evidence/2026-10-25-cockpit-surface/README.md) — consumer: [cockpit-surface issue](../_archive/issues/2026-10-24-cockpit-surface-visual-system.md).
- [Run provenance live check](evidence/2026-10-25-cockpit-process/README.md) — consumer: [cockpit-process-view](../_archive/issues/2026-10-24-cockpit-process-view.md).
- [npm DSH page/model turns](evidence/2026-10-27-npm-dsh-page-turns.md) — consumer: [evaluation](../../docs/evaluation.md) and the README status.
- [L4 clean single-session observation](evidence/2026-10-28-l4-clean-single-session.md) — consumer: [evaluation](../../docs/evaluation.md) and the README status.
- [Executive UX live checks](evidence/2026-10-28-executive-ux-live/README.md) — consumer: [executive-ux issue](../issues/2026-10-28-executive-ux.md).

## Active reviews

- [Cockpit v2 decision-surface review](reviews/2026-10-23-cockpit-v2-decision-surface-review.md)
  — consumer: [Cockpit v2 issue](../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md).
- [C0 decision brief prototype](reviews/2026-10-23-cockpit-c0-brief-prototype.md)
  — consumer: [Cockpit v2 issue](../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md).

## Active design notes

- [Executive UX — from engineering console to decision table](2026-10-28-executive-ux.md)
  — consumer: review; expected to become three OpenSpec changes
  (`executive-language`, `executive-cockpit`, `decision-pack`). Not authority;
  no behavior change until a change lands.

## Active programs

None. The BizSim-on-DSH gap program closed on 2026-10-23; its 12 cards (11 gap
issues + cockpit) are `已结` and landed through archived OpenSpec changes.

## Archived

Landed evidence (L1/L2/BP/G7/G8/HITL) and the 2026-10-22 fresh-agent review have
moved to [`_backlog/_archive/research/`](../_archive/research/). The
2026-10-27 six-dimension cleanup sweep and the 2026-10-28 second sweep moved
there after their landing work closed; the second sweep reached all six A−. The
[BizSim-on-DSH gap program](../_archive/research/programs/bizsim-harness-gap/README.md)
moved there with its landing record and closed issue cards. The archive is
history; do not read it before the current contracts. `docs/evaluation.md` and
`docs/decisions.md` keep direct links to the specific evidence they cite.

## See also

- The backlog rules: [_backlog README](../README.md)
- The archive contract: [_archive README](../_archive/README.md)
- The invariant index: [CHARTER](../../CHARTER.md)
- Where facts live: [00-index](../../docs/00-index.md)
