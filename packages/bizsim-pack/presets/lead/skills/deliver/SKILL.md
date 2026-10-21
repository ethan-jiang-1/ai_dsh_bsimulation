---
name: deliver
description: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, and present.
---

# Deliver

1. If `decision_review`: build 2–3 candidates, run PEV-C, get H2 disposition.
2. Write `deliverables/FINAL.md` with these sections:
   one-minute summary; decision question; BP basis and fragile assumptions;
   scenario table; D-IDs; panel consensus/dissent; red-team findings;
   risks/triggers; 90-day actions; evidence map; human decision record.
3. Every material claim cites B-*, D-*, or an evidence file. No unsourced
   numbers. Every open gap is disclosed.
4. Run `./bin/bsim check <run> --gate final`, then `./bin/bsim publish <run>`.
5. Call `present` on `deliverables/FINAL.md`. No present = no delivery.
6. Do not rewrite state or decisions to make the brief look cleaner.
