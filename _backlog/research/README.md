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

None. Completed observations live under [`_backlog/_archive/research/evidence/`](../_archive/research/evidence/); their historical consumers link there directly.

## Active reviews

None.

## Active design notes

- [BizSim product positioning and intake](2026-10-29-bizsim-product-positioning.md)
  — preliminary note; superseded as the canonical product journey by the active
  [program](programs/2026-10-29-bizsim-product-journey/README.md).

## Active programs

- [BizSim product definition and decision journey](programs/2026-10-29-bizsim-product-journey/README.md)
  — canonical research for the three related issue cards; product decisions and
  change decomposition remain open.

The BizSim-on-DSH gap program closed on 2026-10-23; its 12 cards (11 gap issues
+ cockpit) are `已结` and landed through archived OpenSpec changes.

## Archived

Landed evidence (L1/L2/BP/G7/G8/HITL), the cockpit implementation reviews and
observations, the run-bundle and case-lifecycle design notes, and the completed
executive UX design have moved to [`_backlog/_archive/research/`](../_archive/research/).
The 2026-10-27 six-dimension cleanup sweep and the 2026-10-28 second sweep moved
there after their landing work closed; the second sweep reached all six A−. The
[BizSim-on-DSH gap program](../_archive/research/programs/bizsim-harness-gap/README.md)
moved there with its landing record and closed issue cards. The archive is
history; do not read it before the current contracts. Current status/evaluation
pages keep direct links only to evidence that still has an active consumer.

## See also

- The backlog rules: [_backlog README](../README.md)
- The archive contract: [_archive README](../_archive/README.md)
- The invariant index: [CHARTER](../../CHARTER.md)
- Where facts live: [00-index](../../docs/00-index.md)
