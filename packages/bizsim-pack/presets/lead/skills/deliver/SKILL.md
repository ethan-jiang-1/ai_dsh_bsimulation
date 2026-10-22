---
name: deliver
description: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, present, and publish.
---

# Deliver

1. Record H2 first, for every run type:
   `./bin/bsim decide <run> --type candidate_disposition --option <adopt|revise|alternative|reject>`
   (`--owner operator` when the answer was prepared). For `decision_review`, run
   PEV-C and get the disposition on a named candidate.
2. Write `deliverables/FINAL.md` with these sections:
   one-minute summary; decision question; BP basis and fragile assumptions;
   scenario table; D-IDs; panel consensus/dissent; red-team findings;
   risks/triggers; 90-day actions; evidence map; human decision record; open gaps.
3. Every material claim cites B-*, D-*, or an evidence file. No unsourced
   numbers. The `Human decision record` cites a real `DEC-*`; `Open gaps` has
   content (write `none` when there is none).
4. Run `./bin/bsim check <run> --gate final`, then
   `./bin/bsim advance <run> --to closed` (it also runs `structure`).
5. Call `present` on `deliverables/FINAL.md`.
6. Run `./bin/bsim publish <run>`; it verifies the session log's
   `deliverables/presented` record for FINAL. No present = no publish.
7. Do not rewrite state or decisions to make the brief look cleaner.
