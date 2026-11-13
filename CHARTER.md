# CHARTER — how this repo stays honest

> Read when: you are about to change behavior, accept a change, or judge a claim.

This page is an **index of invariants**, not a spec. It names the owner and the
detector for each rule so a rule cannot live only in prose. When this page and
`openspec/specs/` disagree, the spec wins; when this page and a policy disagree,
the policy owns the admission rule.

## 1. The host is the skeleton

- **Invariant:** DSH is the runtime; `vendor/dsh` is a pinned, read-only submodule.
- **Owner:** [68-distribution](docs/guides/68-distribution.md) + [distribution spec](openspec/specs/distribution/spec.md).
- **Detector:** `pnpm verify` (`pack` rejects a package `bin`, `terms` rejects the retired vocabulary).
- **Anti-pattern:** a parallel runtime, a copied client bundle, or a second
  executable entry.

## 2. One state writer — with an honest limit

- **Invariant:** `<workspace>/runs/case-<slug>/state.json` is written by `bsim` only.
  The Lead session is created on the project workspace, not the run; the run is
  its bound effective working directory.
- **Owner:** [run-protocol spec](openspec/specs/run-protocol/spec.md).
- **Detector:** structure gate + the CLI tamper test.
- **Limit:** a coherent hand edit that also repairs `CURRENT.md` and the
  digests is not distinguishable from a legitimate write without a trusted
  external log. We detect inconsistency, not authorship. Do not claim more.
- **Anti-pattern:** a second state file, or a checker that writes state.

## 3. A gate must be able to go red on the shape it claims

- **Invariant:** wrong types, wrong columns, and prose where a section is
  required must fail; a gate returns data, never a raw fs exception.
- **Owner:** the gate and its requirement in `openspec/specs/`.
- **Detector:** a negative test per gate; fixtures are minimal-realistic.
- **Anti-pattern:** `has(text, 'section')` for a heading, empty-array-only
  checks, `not_<column>` accepted as `<column>`, or a gate that has never
  caught a violation.
- **Policy:** [evidence and claims](openspec/policies/evidence-and-claims.md).

## 4. A proof names the assertion, not the file

- **Invariant:** every requirement in `docs/spec-trace.md` points at a test that
  would go red if the requirement regressed; a scenario that cannot be tested
  is marked `human:` with a reason.
- **Owner:** [spec-trace](docs/spec-trace.md) + its guard test.
- **Limit:** the guard checks that the proof cell names a test the file contains,
  not that the test asserts the requirement's THEN; closing that gap is a live
  obligation, not a solved one.
- **Anti-pattern:** a test-name substring that proves a nearby behavior, or a
  requirement with several clauses behind one narrow test.
- **Policy:** [evidence and claims](openspec/policies/evidence-and-claims.md).

## 5. Every failure leaves an artifact; a page claim joins page and log

- **Invariant:** a failed check, turn, or publish leaves a durable row or
  report; an end-to-end claim names the screenshot, the report, the session id,
  and the project-workspace + bound-run match.
- **Owner:** [feedback and traces](docs/design/70-feedback-and-traces.md)
  (design-owned; no `run-protocol` requirement yet — that is a known gap, not a
  second authority).
- **Detector:** `probes/e2e/session.mjs` report + `bsim trace`.
- **Anti-pattern:** stdout-only evidence, overwriting the only failure report,
  or showing another run's session as this run's symptoms.

## 6. Humans own the decisions; operator is not human

- **Invariant:** H0/H1/H2 are recorded as decision rows; an operator-prepared
  answer is marked `operator`.
- **Owner:** [run-protocol spec](openspec/specs/run-protocol/spec.md) +
  [human decision boundaries](openspec/policies/human-decision-boundaries.md).
- **Detector:** the decisions ledger and human review.
- **Limit:** H0/H1 recording is procedural, not fully gated; a green gate is
  never a human decision.
- **Tier:** L4 human review is release acceptance, not a per-change R&D gate
  (D114); R&D acceptance is L0-L3. Runtime H0/H1/H2/FINAL sign-off remains
  human-owned under this section.

## 7. Intent → contract is a narrow bridge, and the record is complete

- **Invariant:** one issue maps to the fewest changes; a change lands one
  bounded contract question / reviewable slice (typically 2–4 requirements,
  at most 2 capabilities and 6 total A+M+R blocks); tasks and the delivery
  record are complete before archive. A card and its carrier archive in one
  closeout; review is a guard recorded at close, not a state.
- **Owner:** [issues-to-openspec](_backlog/methods/issues-to-openspec.md) +
  [_backlog/AGENTS.md](_backlog/AGENTS.md) + [openspec/AGENTS.md](openspec/AGENTS.md).
- **Detector:** `pnpm openspec:check` + the archive audit + the card's review record.
- **Anti-pattern:** a card as a second spec, a change that is only a file list,
  an archived change with open tasks, or "card closed, change alive".
- **Policy:** [simple reliable control](openspec/policies/simple-reliable-control.md).

## 8. Disclosure is a budget

- **Invariant:** `AGENTS.md` routes; load the narrow doc for the task; review
  snapshots are history, never a first read.
- **Owner:** [AGENTS](AGENTS.md) + [00-index](docs/00-index.md).
- **Detector:** the doc-contract test (charter linked, no review in Read first).
- **Anti-pattern:** a 200-line review in "Read first", one rule repeated in four
  carriers, or a policy that nothing links to.

## 9. Long-lived runs are snapshots, not frozen truth

- **Invariant:** a run's manual is a versioned copy; when it drifts from the
  pack, `bsim status` warns before an agent trusts it.
- **Owner:** run-protocol + [run manual](packages/bizsim-pack/scaffold/AGENTS.md) (pack scaffold).
- **Detector:** the manual-drift warning and the run audit.
- **Anti-pattern:** a reviewed run still following a manual that says FINAL
  exists only at `closed`.

## 10. Every interface string is bilingual from the first commit

- **Invariant:** every user-facing string in the cockpit client bundle (labels,
  buttons, empty/error states, tooltips, aria-labels, tab titles, form fields and
  options, relative time) is a `bizsim` dictionary key present in both `zh` and
  `en`; no literal copy; a new key ships both locales in the same change.
- **Owner:** [45-cockpit-copy](docs/design/45-cockpit-copy.md).
- **Detector:** `tests/contracts/cockpit-client.spec.mjs` — key parity, every
  static `tr`/`t` key resolves, no CJK literal outside the zh dictionary. An
  English literal is a review rule, not machine-proven.
- **Anti-pattern:** a new tab/button/error with a literal `Cases`/`案件`, a key
  added to only one dictionary, or a `tr` reference with no key.

## 11. A test file's name is its evidence lane

- **Invariant:** every suite under `tests/` declares its lane by suffix:
  `*.spec.mjs` (in-process), `*.e2e.mjs` (spawns the product), `*.entry.mjs`
  (real browser, host, or tarball), and `tests/checks/*.test.mjs` (the dev gates
  themselves). The suffixes do not overlap, so the name alone selects the lane;
  a suite matches exactly one.
- **Owner:** [docs/testing.md](docs/testing.md) + `checks/test/lanes.mjs`.
- **Detector:** `tests/checks/suite-discovery.test.mjs` (pure grammar + live
  tree) and `pnpm test` (the runner refuses an orphan, a spec that spawns, or a
  checks suite with another suffix). `pnpm verify:fast` does not run tests, so
  the lane is proven at push/CI.
- **Anti-pattern:** `*.proc.test.mjs`, a `.test.mjs` outside `tests/checks/`, a
  new suffix absent from the lane table, or a spec that imports
  `child_process`.

## See also

- Where each kind of fact lives: [00-index](docs/00-index.md)
- The admission policies: [openspec/policies](openspec/policies/)
- What "done" means: [evaluation](docs/evaluation.md)
