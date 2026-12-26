## MODIFIED Requirements

### Requirement: The decision pack renders one page and degrades explicitly

`bsim pack <runDir>`, `GET /bizsim/final?format=clean`, and the cockpit one-pager copy action SHALL share `src/shared/executive-brief-export.ts` (`one_pager|board_memo|full_pack` linked to `posture.output`), stripping HTML comments, 64-hex digests, and raw English enums while keeping a 4-item honest verification footer, refusing in-case `--out` paths, leaving on-disk `FINAL.md` untouched (`R-018`), and degrading gracefully on legacy/not-ready/cold-cache cases.

#### Scenario: Ready pack renders one page while invalid briefs, newlines, or in-case --out degrade or refuse

- **WHEN** `bsim pack` renders a valid brief, a legacy/not-ready/multi-line-scalar brief, or receives `--out` pointing inside the case (directly or via symlink)
- **THEN** valid briefs render cleanly in the case language, defective briefs degrade explicitly without injected headings, and in-case `--out` targets fail without writing

#### Scenario: Clean export route and copy button strip machine syntax, keep honest footer, and retain raw draft

- **WHEN** `GET /bizsim/final?format=clean` or the primary copy button runs on a ready case versus `schema < 9`, `not_ready`, or cold cache, or the user selects the secondary raw audit copy action
- **THEN** clean output strips HTML comments, 64-hex digests, and raw English enums while preserving the 4-item honest verification footer, legacy/not-ready/cold-cache falls back gracefully to raw `FINAL.md`, and the secondary action copies the raw audit draft without mutating disk
