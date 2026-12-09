# Design

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-710 | A Lead turn must produce a gated artifact whose carrier states part of the gate's rules (by design) | The Lead reads the installed pack's implementation (`lib/bsim-cli.js`, `scripts/bsim/commands/*.ts`, `src/lib/*.ts`) — 59 reads in one recorded run, 9 for `DECISION.json` | `tests/contracts/lead-reading-surface.spec.ts`, `tests/contracts/template-skill-gate-conformance.spec.ts` |

## Context

Model-visible agent plane only: the case manual `scaffold/AGENTS.md` (copied into every case by `bsim init`, injected as the workspace instruction on every bound-case turn), `reference/PHASES.md` and `reference/OPERATIONS.md`, one Lead skill, and a new shipped template. No gate, CLI, state, host, or client code changes.

Two budgets shape where the fix can live. The case manual has an entry budget of 60 lines / 500 words and sat at 60 / 496; the Lead persona has 76 B left under R-015's 6,200 B. So the per-turn boundary is one terse sentence in the manual, and the sentence that says where a field contract *is* stated lives in the phase contract's rule paragraph (`reference/PHASES.md`, 5,166 / 5,200 B audited ceiling).

- Checked rejected: R-014, R-015, R-016, R-017, R-018 (`pnpm openspec:rejected --domain agent`). R-015: the resident persona is untouched; the boundary is an on-demand-free, budgeted manual line. R-018: nothing structural is translated, and the template's enum lists are compared with the gate's own messages rather than a hand-kept list. R-014 / R-016 / R-017: tool faces, ask timeouts, and checkpoints are untouched. No trigger fires (T-012 / T-014 are about compass refresh and a case map, not this boundary).

## Goals / Non-Goals

Goals: a shipped carrier the Lead reads on every bound-case turn says the pack's code is not a reading surface; the phase contract names the designed alternative (a skill, a template, or the gate's `check` message); the one artifact named by the card has a shipped schema instance whose completeness is proven against the real validator.

Non-goals: proving a model obeys (live `probe:trajectory`, n≥3 — not collected); changing any gate rule or message; raising the manual's entry budget; adding a trajectory smell; shipping templates for other artifacts or making "every gate ships a template" a contract.

## Decisions

- **The boundary lives once, in the manual's reading rule — as a more specific restatement.** Every one of the 59 reads happened after the case was bound, while a skill step was in flight. The resident persona is present in all those turns too and already states the general confinement (the quoted contract); it was ignored. The manual is the other per-turn carrier and the one that owns the case-tree reading rule, so the specific restatement belongs there. Step 3 becomes `Read only what the skill names, not the pack's code. Do not scan the tree.` — 499 words, inside the entry budget. It does not list directories: three tokens did not fit, and `reference/PHASES.md` names them.
- **The alternative lives in the phase contract.** `reference/PHASES.md` already opens with the three artifact rules (`file as interface`, `content = done`, `template = schema instance`); the new sentence adds that `lib/`, `src/`, and `scripts/` implement the gates and that a skill, a `*.template.*` file, or the gate's `check` message states every field. Gate messages name what they reject; not every gate lists allowed values (the basis and sources gates do not), so the sentence claims only that — what to follow when a field is rejected. The claim that this sentence changes behaviour is the live falsifier, not a carrier test.
- **`assessment/DECISION.template.json` is a schema instance of the brief gate, taught through its placeholders.** JSON carries no comments, so each placeholder is `<…>`: an enum placeholder lists the allowed values (`<go|conditional_go|no_go|insufficient_evidence>`), a conditional field carries its condition after `;` (`<decision deadline or trigger; required unless quick_review>`), and `<DEC-*>` marks the confirmed decision set. `bsim init` copies the whole template tree, so nothing else is needed for it to reach a new case.
- **The template is proven by the gate, not by a second list.** `template-skill-gate-conformance.spec.ts` fills the template mechanically (first enum alternative, fixed typed tokens), asserts the unfilled template is refused as placeholders for all three run types, the filled one has zero errors from `validateBrief` for all three run types against a real run's state, each enum list equals the set the gate itself prints for an invalid value, and the real `runGate(..., 'brief')` passes after `writeBrief`. A later gate rule therefore turns this test red instead of letting the template drift.
- **`ask.options[].protocol_option` teaches the `review_route` options.** The brief is first written before the reviewed advance, while the route choice is the pending checkpoint; the cockpit keeps only authored options that belong to the pending checkpoint's set. The test compares every checkpoint-option placeholder with `DECISION_OPTIONS`, and every gate-enum placeholder with the gate's own printed set, discovering the placeholders instead of listing them.
- **Pointers, not copies.** The `synthesize` skill and `reference/OPERATIONS.md` name the template in one clause and keep their existing field prose; the skill stays at 3,594 B (default 4,096 B ceiling).
- **The persona is not touched.** Its confinement sentence is the general rule that was ignored 59 times; the manual reaches the same turns and owns the reading rule. 77 B are free under R-015, so this is a placement choice, not a byte-forced one: one home is enough.

## Alternatives

- Put the boundary in the Lead persona: 77 B are free under R-015, but the manual already reaches every bound-case turn and owns the reading rule; one home is enough.
- Raise the manual's 500-word entry budget: the budget is a cost contract for injected context, not something a fix may move.
- Repeat the rule in each of the seven Lead skills: a per-entry obligation — the next skill forgets it.
- Deny reads of the pack directory in the host tool layer: a host behaviour change on the vendor boundary, outside a carrier fix.
- Add `bsim check --explain <gate>` to print a gate's contract: new CLI surface, a feature decision, not this fix.
- Ship a `DECISIONS.md` template too: its columns and rules are stated in the `synthesize` skill and pinned by the conformance suite; the session's reads of its gate are the same boundary failure.
- Promote to openspec/rejected/: no (local to this change and the alternatives above are not recurring traps)

## Risks / Trade-offs

- Prompt compliance is model-dependent; the suites prove the carriers, not behaviour. The boundary restates a rule the model already ignored 59 times, so whether it changes behaviour is the live falsifier. Live n≥3 trajectories remain **uncollected** and are named as such; the carrier test is not evidence the symptom is gone.
- The manual sentence is terse by necessity; a reader who wants the directory list or the alternative finds them in `reference/PHASES.md`, which the manual's step 4 already names as the contract.
- The template's placeholders are English hints in a structural file, like every other shipped template.
- `--conforms-to` means no spec delta: this change does not claim that every gate ships a template; that generalisation is left to an issue.

## Migration Plan

none: new cases receive the manual, the phase contract, and the template through `bsim init`; existing same-schema cases see ordinary pack drift (`bsim accept-pack`), with no schema or state change.
