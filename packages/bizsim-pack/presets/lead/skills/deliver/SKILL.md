---
name: deliver
description: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, present, and publish.
---

# Deliver

1. The H1 `review_route` must exist at `reviewed`: `finalize`, or `candidates`
   after the case reaches `validated`. If it is `stop`, do not deliver. If the
   case is already `closed`, skip to step 6 (present/publish); do not record H2
   again.
2. At `reviewed` or `validated`, record H2 first, for every run type:
   `./bin/bsim decide <run> --type candidate_disposition --option <adopt|revise|alternative|reject>`
   (`--owner operator` when the answer was prepared). For `decision_review`, run
   PEV-C on the active candidate and record the disposition without a second
   `--candidate` unless it is the active one; a non-candidate run records `none`.
3. Write `deliverables/FINAL.md` with these sections:
   one-minute summary; decision question; BP basis and fragile assumptions;
   scenario table; D-IDs; panel consensus/dissent; red-team findings;
   risks/triggers; 90-day actions; evidence map; human decision record; open gaps.
   Add `- outcome_kind: adopted|revised|alternative|rejected` matching the H2
   option. The evidence map is a `claim | basis | judgment | decision | evidence`
   table; key judgments and the source map cite only accepted/revised D-IDs.
   FINAL may be written from `reviewed` once H2 exists; `closed` is terminal.
4. Every material claim cites B-*, D-*, or an evidence file. No unsourced
   numbers. The `Human decision record` cites a real `DEC-*`; `Open gaps` has
   content (write `none` when there is none).
5. Run `./bin/bsim check <run> --gate final`, then
   `./bin/bsim advance <run> --to closed` (it also runs `structure`).
6. Call `present` on `deliverables/FINAL.md`.
7. Run `./bin/bsim publish <run>`; it verifies the session log's
   `deliverables/presented` record for FINAL. No present = no publish.
8. Do not rewrite state or decisions to make the brief look cleaner.
