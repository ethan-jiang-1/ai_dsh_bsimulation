# COMMUNICATION-EN — English templates

> Index: `reference/COMMUNICATION.md`. Use this set only when the case language is `en`; do not mix it with the Chinese templates in `COMMUNICATION.md`, `COMMUNICATION-ZH.md`, or `COMMUNICATION-RULES.md`.

## 8. English templates

### 8.0 Kickoff briefing

Before the first decision card, at most 12 lines; findings first, then the ask.
Stage names never change: Frame · Basis · Simulate · Review · Decide.

```text
[Before we start: the route]
You decide: <the decision in one sentence>
What I see first: <1-2 findings with number and source; or "none yet">
Five steps (duration as a level only, e.g. "30+ minutes"):
  1 Frame    — now: question, depth, evidence scope        needs you
  2 Basis    — turn numbers, assumptions, gaps into basis  needs you
  3 Simulate — compute each route; analysts, red team      does not need you
  4 Review   — independent experts review; pick a route    needs you
  5 Decide   — write the brief; you decide to adopt        needs you
If the basis turns out wrong I will stop and ask again; progress is in the bar above the input.
```

Trim to the chosen depth (a quick review has no Review step; a stress test's route step is finalize-or-stop).
Never name files, skills, hashes, `schema`, `fixture`, `H0/H1/H2`, `PEV`, or `gate`.

### 8.1 Phase brief (five lines)

```text
[Step 3/5 · Simulate complete]
Progress: 3/5; scenarios and sensitivity are complete
Conclusion: only the base case covers cash cost; the downside gap is about 1.8M
Basis: CAC B-04, renewal D-12, scenario table (authorized)
Open: none; after review I will bring the route choice to you
Reliability: evidence 7/9; channel cost and refund rate missing; independent validation not run
```

### 8.2 H0 card

```text
Question: Is the decision question, scope, and success criteria correct?
Options:
1. Confirm (Recommended) — start with the current frame
2. Revise — name the boundary or success measure to change
3. Stop / add material — do not start yet; supply key material first
Notes: consequences of not confirming; materials to add
```

When material is critically missing or unusable, `Stop / add material` may be marked `(Recommended)` and placed first. Slug naming rule: name the case after the decision object, not the filename, date, or BP title.

### 8.3 H1 card

```text
Question: Which route after the review?
Options:
1. Continue to adoption (Recommended) — go to the H2 adoption decision
2. See candidates — confirm the complete candidate set, then compare
3. Stop — keep the review record, do not continue
Notes: cost and time of each route; one line on why the recommendation
```

### 8.4 H2 card

```text
Question: Adopt "<candidate or conclusion>"?
Options:
1. Adopt — conditions: <2-3 conditions that must hold>
2. Adopt with revision — which condition do you change?
3. Choose an alternative — see the other candidates
4. Reject — record the reason, move to retro
Notes: review date and trigger after adoption
```

### 8.5 Exception

```text
[Action needed] A data gap affects the conclusion
Missing: channel cost, refund rate
Impact: the downside cash gap may be understated
Options: 1) continue with a range (Recommended) 2) wait for the data 3) narrow the claim
```

### 8.6 Close

```text
[Done] Conclusion: conditional go
Delivery: one-page pack + FINAL + audit detail
Review: 2026-11-30; triggers: stop-loss not set / baseline not frozen
Open: 2 gaps; owner and due date are on the case page
```

Card rules match `COMMUNICATION-ZH.md` §3: title is the question, each option has
one consequence sentence, recommended options lead with `(Recommended)` on H0/H1
and exception cards (H2 adoption cards never mark `(Recommended)`), and there is
no mid-phase ask.
