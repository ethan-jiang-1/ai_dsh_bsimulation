# CHARTER — how this repo stays honest
> Read when: you are about to change behavior, accept a change, or judge a claim.

This page is an **index of invariants**, not a spec. It names the owner and detector for each rule. When this page and `openspec/specs/` disagree, the spec wins; when this page and a policy disagree, the policy owns the admission rule.

## 1. The host is the skeleton
- **Invariant:** DSH is the runtime; `vendor/dsh` is a pinned, strictly read-only submodule — zero edits, patches, forks, or untracked files; any adjustment requires an explicit, deterministic human instruction and may proceed **only** via clean upstream sync.
- **Owner:** [distribution/contract](docs/distribution/contract.md) + [distribution spec](openspec/specs/platform/distribution/spec.md) + [host-boundary spec](openspec/specs/platform/host-boundary/spec.md).
- **Detector:** `pnpm verify` (`vendor`, `host-boundary`, `pack`, `terms`) and `tools/dev/hooks/pre-commit`.
- **Anti-pattern:** editing, patching, forking, cherry-picking, or leaving dirty/untracked files inside `vendor/dsh/`, agent-initiated or non-upstream-sync gitlink bumps, a parallel runtime, a copied client bundle, or a second executable entry.

## 2. One state writer — with an honest limit

- **Invariant:** `<workspace>/runs/case-<slug>/state.json` is written by `bsim` only. The Lead session is created on the project workspace; the run is its bound working directory.
- **Owner:** [run/protocol spec](openspec/specs/run/protocol/spec.md).
- **Detector:** `packages/bizsim-pack/src/lib/gates/structure.ts` + `tests/cli/surface.e2e.ts` (observes a tampered state without rewriting it) + `tests/cli/calc.e2e.ts`.
- **Limit:** a coherent hand edit that also repairs `CURRENT.md` and the digests is not distinguishable from a legitimate write without a trusted external log. Do not claim more.
- **Anti-pattern:** a second state file, or a checker that writes state.

## 3. A gate must be able to go red on the shape it claims

- **Invariant:** wrong types, wrong columns, and prose where a section is required must fail; a gate returns data, never a raw fs exception.
- **Owner:** the gate and its requirement in `openspec/specs/`.
- **Detector:** `tests/lib/gates/round2-gate-totality.spec.ts` (every gate returns data on wrong-kind artifacts) + `tests/lib/gates/hostile-artifact-matrix.spec.ts` (one bad artifact fed to brief, final, PEV and runGate without a throw).
- **Anti-pattern:** `has(text, 'section')` for a heading, empty-array-only checks, `not_<column>` accepted as `<column>`, or a gate that has never caught a violation.
- **Policy:** [evidence and claims](openspec/policies/evidence-and-claims.md).

## 4. A proof names the assertion and matches the public seam

- **Invariant:** every requirement in `docs/reference/spec-trace.md` points at a test that goes red if the requirement regressed and exercises that capability's public entry (`runGate` or CLI for `run-gates`, never an internal helper suite — the former `core/` subjects, matched by name under `tests/lib/`); mutant baselines follow the same rule.
- **Owner:** [spec-trace](docs/reference/spec-trace.md).
- **Detector:** `checks/gates/openspec.ts` (seamProofErrors).
- **Limit:** the guard checks proof existence and seam layer, not semantic strength of every THEN; `pnpm test:mutants` narrows that gap on canonical defects.
- **Anti-pattern:** proving a `run-gates` rule or mutant only against an internal helper suite, or a substring that proves a nearby behavior.
- **Policy:** [evidence and claims](openspec/policies/evidence-and-claims.md).

## 5. Every failure leaves an artifact; a page claim joins page and log

- **Invariant:** a failed check, turn, or publish leaves a durable row or report; an end-to-end claim names screenshot, report, session id, and project-workspace + bound-run match.
- **Owner:** [traces-and-feedback](docs/architecture/traces-and-feedback.md).
- **Detector:** `probes/e2e/session.ts` report + `bsim trace` + `tests/lib/evidence/session-adapter.e2e.ts`.
- **Anti-pattern:** stdout-only evidence, overwriting the only failure report, or showing another run's session as this run's symptoms.

## 6. Humans own the decisions; operator is not human

- **Invariant:** H0/H1/H2 are recorded as decision rows; an operator-prepared answer is `operator`.
- **Owner:** [run/protocol spec](openspec/specs/run/protocol/spec.md) + [human decision boundaries](openspec/policies/human-decision-boundaries.md).
- **Detector:** `packages/bizsim-pack/src/lib/ask-receipt.ts` + `packages/bizsim-pack/src/host/ask-receipts.ts` + `packages/bizsim-pack/src/hitl/egress.ts` + `tests/lib/host/ask-receipts.spec.ts` + `tests/lib/run/human-ask-receipts-v14.e2e.ts`.
- **Limit:** `v14+` verifies a non-pending, non-skipped human reply or turn participated in the decision (and `v7–v13` stay exempt); a verified receipt proves participation, not business judgment quality, and a green gate is never a human decision.
- **Tier:** L4 human review is release acceptance, not a per-change R&D gate ([R-054](openspec/rejected/repo.md#r-054)); R&D is L0-L3.

## 7. Intent → contract is a narrow bridge, and the record reconciles with git

- **Invariant:** one issue maps to the fewest bounded changes (`skip_specs` never touches `packages/bizsim-pack/src/`); `Delivery Record.影响面` reconciles bidirectionally with git diff; closing an issue itemizes every `AC1..ACn` coordinate and uses independent review on guarded seams; `openspec/` is the single four-quadrant authority (`specs/`, `rejected/`, `triggers.md`, `policies/`) with zero parallel decision ledger outside `openspec/`.
- **Owner:** [issues-to-openspec](openspec/methods/issues-to-openspec.md) + [_backlog/AGENTS.md](_backlog/AGENTS.md) + [openspec/AGENTS.md](openspec/AGENTS.md) + [openspec/rejected](openspec/rejected/README.md).
- **Detector:** `pnpm openspec:check` + `pnpm openspec:archive` + `checks/gates/rejected.ts` + the archive audit.
- **Anti-pattern:** `skip_specs: true` on runtime code, phantom untouched files in `影响面`, unreconciled `AC` items, author self-review on a `gate`/`protocol`/`state` closeout, or reviving a second decision ledger under `docs/`.
- **Policy:** [simple reliable control](openspec/policies/simple-reliable-control.md).

## 8. Disclosure is a budget

- **Invariant:** `AGENTS.md` routes; load the narrow doc for the task; review snapshots are history.
- **Owner:** [AGENTS](AGENTS.md) + [docs/README](docs/README.md).
- **Detector:** `tests/contracts/doc-contract.spec.ts` + `checks/gates/process.ts`.
- **Anti-pattern:** a review in "Read first", one rule repeated across carriers, or an unlinked policy.

## 9. Long-lived runs are snapshots, not frozen truth

- **Invariant:** a run's manual is a versioned copy; when it drifts, `bsim status` warns first.
- **Owner:** run-protocol + [run manual](packages/bizsim-pack/scaffold/AGENTS.md) (pack scaffold).
- **Detector:** `packages/bizsim-pack/src/lib/manual.ts` (its describeManualDrift warning, surfaced by `bsim status`) + `tests/lib/case/portability.e2e.ts`.
- **Anti-pattern:** a reviewed run still following a stale manual contract.

## 10. Every interface string is bilingual from the first commit

- **Invariant:** every user-facing string in the cockpit client bundle is a `bizsim` dictionary key present in both `zh` and `en`; no literal copy; a new key ships both locales in the same change.
- **Owner:** [cockpit-copy](docs/architecture/cockpit-copy.md).
- **Detector:** `tests/contracts/cockpit-client.spec.ts`.
- **Anti-pattern:** a literal `Cases`/`案件`, a single-locale key, or an unresolved `tr` key.

## 11. Lane grammar — explore at the top, demote the defense

- **Invariant:** `.spec.ts` in-process, `.e2e.ts` spawns the product, `.entry.ts` real entry, `tests/checks/**/*.test.ts` policy tests (no overlap). Use live E2E to discover cross-layer risks, never as the default regression home; demote every finding to the cheapest deterministic seam using `vendor/dsh` production runtimes (`SlotRegistry`, `cordis-plugin-include`, Cordis HMR `dispose()`, `dsh-llm-replay`) instead of fake runtimes or repeated-spawn E2E.
- **Owner:** [docs/engineering/testing.md](docs/engineering/testing.md#explore-at-the-top-demote-the-defense) + `checks/test/lanes.ts`.
- **Detector:** `suite-discovery.test.ts`, `dsh-plugin-lifecycle.spec.ts`, `dsh-bundle-composition.spec.ts`, `pnpm test:mutants`, `probes/e2e/dom-replay.ts`.
- **Anti-pattern:** `*.proc.test.ts`; blocking CI on exploratory browser/LLM scripts; fake React/fake `ctx` where DSH's real runtime runs in-process; repeating multi-process CLI fixture setup per test.

## 12. One artifact channel — fail-closed grammar and contained writes

- **Invariant:** run Markdown artifacts are parsed only through `src/lib/document.ts` + `src/lib/md.ts` (fail-closed `G1`–`G16`, `G21`) and path-contained/written through `src/lib/paths.ts` + `src/lib/write.ts` (`G17`–`G20`); AST checks also forbid raw case fs I/O, silent error collapse, and unchecked JSON derefs.
- **Owner:** [artifact-grammar](docs/architecture/artifact-grammar.md) + [run/gates spec](openspec/specs/run/gates/spec.md).
- **Detector:** `pnpm verify` (`document-only`) + `pnpm test:mutants` + the real-gate grammar corpus.
- **Anti-pattern:** `.split('|')` or `/^## /m` in `src/lib/`, silent partial rows on malformed tables, or uncontained case writes.

## 13. One verb per maintenance root, stated where it is read

- **Invariant:** `checks/` judges, `probes/` shows, `tools/` operates; each root states its face, what it holds and what it refuses on its own first screen and in the contract, and every group carries its root's verb or a registered exception.
- **Owner:** [surfaces](docs/engineering/surfaces.md) + [surface-redirects](docs/reference/surface-redirects.md).
- **Detector:** `pnpm verify` (`surface`); negatives in `tests/checks/gates/surface.test.ts`.
- **Anti-pattern:** a face named without a holds/refuses statement, an unclassified group, a gate whose scan root no longer exists, or a retired path with no redirect row.

## 14. Agent evaluation and harness metabolism stay honest and DSH-native

- **Invariant:** agent behavior claims pin `(model snapshot, pack digest, eval SHA)`, isolate read-only per-trial snapshots (`Rc` + `Mb = 0`, Minefield, first-attempt, `repeat >= 3` `pass^k`/conditional NFR), keep uncalibrated or same-family LLM judges out of blocking gates, guard test/coverage/mutant baselines against silent relaxation, and metabolize prompt/rule crutches atop `vendor/dsh` primitives.
- **Owner:** [evaluation](docs/engineering/evaluation.md) + [testing](docs/engineering/testing.md).
- **Detector:** `pnpm verify` (`process`, `host-boundary`, `vendor`, `baseline-guard`) + `pnpm test` (`tests/checks/test/executed-guard.test.ts`, `tests/checks/test/lane-ssot.test.ts`, `tests/evidence/recorded-turn-replay.e2e.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts`) + `pnpm test:mutants` + `pnpm probe:trajectory` + `pnpm probe:escape-rate` + `pnpm probe:eval -- --self-check` + `pnpm probe:surface-audit` + `tools/dev/run-silent.sh`.
- **Limit:** L0–L3.5 harness gates and rule-metabolism detectors are live; with-key L3.5 evals remain credential-gated (`SKIP` when unset) and L4 / [T-023](openspec/triggers.md) remains human-owned.
- **Anti-pattern:** `n=1` ship claims, silent baseline loosening, flake-masking sleeps/retries, or parallel non-DSH eval harnesses.
- **Policy:** [agent evaluation and harness metabolism](openspec/policies/agent-eval-and-harness.md).

## 15. Language & anti-bloat discipline aligns with vendor/dsh

- **Invariant:** all new code/tests/scripts use strict TypeScript/TSX/CSS Modules + Vitest + `tsx` + Oxlint outside the closed exception list; code length is governed by domain layering, minimal entries, single-line width (`140`), clone blocking, and complexity ratchets (no rigid `max-lines` cliff); static TS never replaces runtime input validators ([R-030](openspec/rejected/repo.md#r-030)).
- **Owner:** [code-discipline](docs/engineering/code-discipline.md).
- **Detector:** `pnpm verify` (`language-discipline`, `verify-no-unknown-casts`, `verify-plugin-entry-exports`, `verify-client-domain-graph`, `complexity`, `static-shapes`), `pnpm lint`, `pnpm dup`, and `tools/dev/hooks/pre-commit`.
- **Anti-pattern:** opening new `.mjs` outside the closed registry, `as unknown` growth, entry export leaks, cross-sibling client imports, `**/lib/**` lint ignore globs, or skipping runtime boundary validation.

## 16. The tracked root is a closed set

- **Invariant:** every tracked top-level entry is registered with a human decision in the [root layout registry](docs/engineering/repo-hygiene.md#root-layout-registry); a new root file or directory is a human decision, never an agent's placement.
- **Owner:** [repo-hygiene](docs/engineering/repo-hygiene.md).
- **Detector:** `pnpm verify` (`root`); negatives in `tests/checks/gates/repo-gates.test.ts`.
- **Limit:** the gate verifies a recorded `human:<date>` decision, not who supplied it; an agent must stop and ask, and a green gate is never a human decision.
- **Anti-pattern:** a scratch directory or notes file at the root, a "temporary" root entry, or a registry row an agent dated without a human answer.

## 17. Designed paths put no approval card in front of the user

- **Invariant:** every BizSim-driven path — dev launch/restart and agent operations, product launch/activation, and product runtime (Lead sessions, the `bsim` CLI, the cockpit client, presets/skills/scaffold copy) — confines reads, writes, and commands to the bound workspace and isolated home so that, under the host default file policy (`workspace-write`, approval=ask), no step submits a host approval card; the pack hides `ui-permission`, so a card is an unactionable dead end for the user. Governed product questions (`basis_authorize`, `research_approve`, H0–H2) are not host cards and stay. Unforeseeable host/OS reality may ask only through the metered valve: in conversation, bilingual, named, recorded, and metabolized back to a zero-card path — never as a designed step.
- **Owner:** [zero-approval-runtime policy](openspec/policies/zero-approval-runtime.md) + [host-runtime spec](openspec/specs/platform/host-runtime/spec.md).
- **Detector:** `pnpm verify` (`host-boundary` gate, zero-approval scan) + `probes/e2e/session.ts` (zero approval cards over real launch + turn).
- **Anti-pattern:** calling `plugin_manager` at runtime, copy recommending `danger-full-access`/`auto-approval`, workspace-escaping writes, "let the user approve" as a workaround, or a recurring extreme situation that is never metabolized.
## 18. Exploratory BP north star and single core What-If engine
- **Invariant:** BizSim models forward-looking exploratory Business Plans via one governed causal `what-if` engine (domain blueprints nest under `what-if`; mathematical rigor stays backend while user surfaces stay plain-language and transparent).
- **Owner:** [scenarios spec](openspec/specs/artifacts/scenarios/spec.md) + [orchestration spec](openspec/specs/agent/orchestration/spec.md).
- **Detector:** `pnpm verify` (`rejected`, `openspec`, `pack`) + `what-if-causal.spec.ts`.
- **Policy:** [exploratory BP simulation](openspec/policies/exploratory-bp-simulation.md).
## See also
- Where each kind of fact lives: [docs/README](docs/README.md) · Policies: [openspec/policies](openspec/policies/) · Done criteria: [evaluation](docs/engineering/evaluation.md)
