# Rejected: repo

## Scope

Rejected repository-governance, OpenSpec control-plane, testing-lane, and
maintenance-surface designs for the `repo` governance domain (rules excluded
from `openspec/specs/` by controlled rebaseline). Enforced by
`checks/gates/rejected.ts`.

## Active

### <a id="r-030"></a>R-030 — Enabling `strictNullChecks` across all product files in one big-bang diff
- **Seam**: `gate`
- **Rejected**: Turning on `--strictNullChecks` globally across all 110+ product files in one noisy commit, or letting `tsc --checkJs` replace runtime validators as the behavioral authority.
- **Why**: Big-bang strictness generates huge churn mixing behavioral risk with type annotations, while TypeScript static types cannot validate untrusted runtime files/JSON/Markdown on disk.
- **Instead**: Ratchet `--strictNullChecks` over the core host/CLI/lib/client floor (`STRICT_FILES` in `checks/gates/static-shapes.ts`) while runtime gates/validators remain authoritative.
- **Reopen when**: Remaining product modules shrink enough to join `STRICT_FILES` incrementally without churn.
- **Origin**: `2026-11-04-static-shape-gate`, `2026-11-23-strict-null-brand-ratchet` (Legacy: D103, D110)

### <a id="r-047"></a>R-047 — Maintaining a parallel decision ledger in `docs/` or a `notes/` / `_backlog/plans/` layer
- **Seam**: `governance`
- **Rejected**: Keeping a standalone docs decision ledger (`decisions.md` + `decision-homes.md`) outside `openspec/`, building thick multi-volume ADR copies under `docs/reference/`, or creating `notes/` or `_backlog/plans/` directories.
- **Why**: A 15 KB routing cap caused zero-sum compression (forcing authors to shorten older decisions to add new ones) and 82% of recent non-bug changes skipped it; thick ADR copies under `docs/` duplicate `openspec/specs/`, `policies/`, `triggers.md`, and `design.md` into a second decaying source of truth.
- **Instead**: Keep all four authoritative quadrants inside `openspec/` (`specs/` What, `rejected/` Rejected, `triggers.md` Deferred, `policies/` + `CHARTER.md` cross-cutting) and single-change reasoning in `openspec/changes/<id>/design.md`.
- **Reopen when**: never: single-authority governance invariant (`CHARTER.md` §7–§8, `openspec/policies/simple-reliable-control.md`).
- **Origin**: `2026-12-04-openspec-rejected-constitution-and-migration`, `CHARTER.md` (Legacy: D6, D146)

### <a id="r-048"></a>R-048 — Putting repo linters, internal symbol names, or retired schemas into `openspec/specs/`
- **Seam**: `governance`
- **Rejected**: Writing repo-side AST linter/typecheck rules (`checks/`), internal React/CSS/helper names, Bug/Issue ticket IDs, or retired schema versions (`< SUPPORTED_SCHEMA_MIN`) inside `openspec/specs/`, or keeping flat 13-capability namespaces / adding a second `bizsim-compact` schema for rebaselines.
- **Why**: Pollutes externally observable product contracts with internal implementation churn, degrades capability discovery, and forces false spec deltas on pure refactors.
- **Instead**: Keep `openspec/specs/` strictly 5-domain nested externally observable behavior (`openspec/CAPABILITIES.md`), put repo invariants in `CHARTER.md` + `openspec/policies/`, and handle taxonomy moves as controlled rebaselines.
- **Reopen when**: never: spec-truth purity invariant (`openspec/CAPABILITIES.md`, `openspec/config.yaml`).
- **Origin**: `2026-11-30-openspec-specs-controlled-rebaseline`, `2026-11-30-openspec-control-plane-and-catalog`, `2026-11-30-openspec-anti-drift-and-conformance-gates` (Legacy: D75, D150, D152)

### <a id="r-049"></a>R-049 — Splitting OpenSpec changes by file/layer/task or exceeding the 2-cap / 4 A+M / 6 total delta envelope
- **Seam**: `governance`
- **Rejected**: Splitting one issue into separate OpenSpec changes per file, layer, test, or owner; inventing custom non-`x-*` top-level `.openspec.yaml` keys; hardcoding pack surface allowlists instead of deriving from `package.json#files`; or bypassing `pnpm openspec:new` / `openspec:archive`.
- **Why**: File/layer splits create change factories that cannot land or verify independently; non-`x-*` keys trigger OpenSpec CLI warnings; hardcoded surface lists miss new shipped trees (`presets/`, `scaffold/`).
- **Instead**: Keep default 1 change per issue (splitting only at independent capability/landing/approval boundaries within <= 2 caps / <= 4 A+M / <= 6 total blocks), use `x-conforms-to` for contract-conforming fixes, and derive shipped surfaces from `package.json#files`.
- **Reopen when**: Upstream OpenSpec adds native capability-level rename or schema-native conformance keys.
- **Origin**: `2026-10-22-backlog-change-cardinality`, `2026-10-25-bridge-governance`, `2026-11-30-openspec-anti-drift-and-conformance-gates` (Legacy: D9, D48, D49, D54)

### <a id="r-050"></a>R-050 — Allowing `fix: direct` bug fixes or closing bugs without red-first `prove-red` evidence
- **Seam**: `governance | testing`
- **Rejected**: Closing bug cards with `fix: direct` (bypassing OpenSpec fix changes), rewriting frozen archived bug/change records in place (e.g. injecting `family:` into archived bug cards), or accepting prose-regex AST gates that ban natural words like `"or"` in ACs.
- **Why**: `fix: direct` let fixes land without regression proofs or Delivery Record reconciliation; rewriting frozen archives corrupts historical evidence; prose-regex gates produce high false-positive churn.
- **Instead**: Route every bug through a fix change (`--conforms-to` or delta) with per-card `pnpm backlog:prove-red` RED->GREEN evidence, keep frozen history immutable (recording historical defect families in `probes/analyze/defect-families.json`), and enforce semantic AC conjunctions in review.
- **Reopen when**: never: defect-proof and immutable-archive invariant (`openspec/methods/bug-fix.md`, `CHARTER.md` §7).
- **Origin**: `2026-11-14-bug-red-green-evidence`, `2026-12-03-defect-family-ledger`, `2026-12-03-probe-evidence-rule` (Legacy: D51, D131, D137)

### <a id="r-051"></a>R-051 — Mixing judge / show / operate verbs inside `checks/`, `probes/`, or `tools/`
- **Seam**: `governance`
- **Rejected**: Keeping mixed judge/show/operate scripts inside `checks/` (such as audit probes, backlog/openspec scaffolders, or release writers), or skipping `docs/reference/surface-redirects.md` / `RETIRED_PREFIXES` when retiring a maintenance path.
- **Why**: Readers and hooks cannot tell which command blocks CI (`judge`), which only shows evidence (`show`), and which mutates state (`operate`), leading to accidental side effects and broken archive pointers.
- **Instead**: Enforce one verb per maintenance root (`checks/`=judge, `probes/`=show, `tools/`=operate), keep root README first-screen holds/refuses declarations synchronized via `checks/gates/surface.ts`, and record every retired maintenance path in `surface-redirects.md`.
- **Reopen when**: never: maintenance-surface contract (`CHARTER.md` §13, `docs/engineering/surfaces.md`).
- **Origin**: `2026-11-17-redirect-identity`, `docs/engineering/surfaces.md` (Legacy: D140, D141, D142, D143)

### <a id="r-052"></a>R-052 — Proving public `run-gates` contracts with internal helper suites or skipping tests silently
- **Seam**: `testing | gate`
- **Rejected**: Pointing `docs/reference/spec-trace.md` `run-gates` rows or `checks/mutants/run.ts` suites at internal helper suites instead of public `runGate`/CLI seams; overlapping test suffixes (`.proc.test.mjs`, spawning subprocesses inside `.spec.mjs`); or letting `0`-test runs or skipped cases pass green.
- **Why**: Internal helper tests stay green even when public CLI/gate wiring breaks; overlapping suffixes misclassify slow subprocess tests into fast unit lanes; silent skips mask dead suites.
- **Instead**: Enforce non-overlapping lane suffixes (`.spec.ts` in-process, `.e2e.ts` subprocess, `.entry.ts` real entry, `tests/checks/**/*.test.ts` policy tests), `executed_tests > 0`, skip-is-red, and public-seam proof checks (`seamProofErrors`).
- **Reopen when**: never: proof-seam and lane-grammar invariant (`CHARTER.md` §4, §11, `docs/engineering/testing.md`).
- **Origin**: `2026-11-13-test-lane-grammar`, `2026-11-13-test-asset-naming`, `2026-11-14-closeout-proof-ratchet`, `2026-12-03-family-oracle-pilot` (Legacy: D127, D129, D133, D138)

### <a id="r-053"></a>R-053 — Cached local smoke-report reuse, advisory-only per-file coverage, or silent baseline relaxation
- **Seam**: `testing | gate`
- **Rejected**: Caching and reusing stale local `pack-install` smoke reports across commits, keeping advisory-only per-file coverage warnings instead of hard ratchets, duplicating tarball install proofs in `pnpm test` alongside `pack-install`, or relaxing `coverage-baseline.json` / `mutants/baseline.json` / `complexity-budget.json` inside unrelated feature diffs.
- **Why**: Cached smoke reuse hides real tarball regressions; advisory coverage lets uncovered debt grow silently; same-context baseline relaxation defeats regression ratchets.
- **Instead**: Run `lint:staged` + `verify:commit` on commit, fast path-scoped local proof on push (`verify --strict-warnings` + `test:spec` + `test:client:whole` on pack changes; opt-in full matrix via `pnpm verify:ci`), and full `verify --strict-warnings` + `test` + `test:mutants` in CI (`test:coverage` disabled in CI/local pipelines by human decision because V8 coverage overhead adds no behavioral signal beyond `test` + `test:mutants`); keep `pack-install` as the sole install proof; ratchet complexity/mutant baselines down only (`baseline-guard`).
- **Reopen when**: never: tiered-gate and baseline-honesty invariant (`CHARTER.md` §14, `openspec/policies/agent-eval-and-harness.md`).
- **Origin**: `2026-11-04-local-gates-simplify`, `2026-11-04-coverage-baseline-slim`, `2026-11-04-install-proof-once`, `2026-11-13-product-file-floor` (Legacy: D104, D105, D106, D107, D108, D109, D132)

### <a id="r-054"></a>R-054 — Treating `n=1` probes or uncalibrated same-family LLM judges as ship gates, or building parallel non-DSH eval harnesses
- **Seam**: `testing | governance`
- **Rejected**: Shipping prompt/skill/model changes on `n=1` anecdotes or static byte diffs alone; using same-family LLM-as-a-Judge or uncalibrated judges as blocking gates; substituting an agent walkthrough for human L4 release acceptance; or building custom sandboxes/replayers/normalizers where `vendor/dsh` already provides them (`dsh-llm-replay`, `redactSessionSnapshotIds`).
- **Why**: `n=1` hides model variance and retry masking; same-family self-grading is systematically biased; hand-written snapshot normalizers drift from DSH's first-seen typed token redaction.
- **Instead**: Pin `(model snapshot, pack digest, eval SHA)` with `repeat >= 3` for L3.5 claims, keep keyless `dsh-llm-replay` + DSH fixed-point normalization in CI, keep L4 human-owned (`T-023`), and reuse `vendor/dsh` native test/replay primitives.
- **Reopen when**: never: honest evaluation and DSH-native harness invariant (`CHARTER.md` §14, `openspec/policies/agent-eval-and-harness.md`).
- **Origin**: `2026-11-13-recorded-turn-baseline`, `2026-11-30-snapshots-fixed-point`, `2026-11-30-recorded-tool-call-scenario`, `docs/engineering/evaluation.md` (Legacy: D114, D130, D134, D149)

### <a id="r-055"></a>R-055 — Using `DSH_BIN="$(command -v dsh)"` or `whence -p dsh` across shells, or moving stable `runtime/` root slots
- **Seam**: `governance | testing`
- **Rejected**: Telling developers to resolve external `dsh` via `command -v dsh` (broken after `source tools/dev/env.sh` shadows `dsh` with a shell function) or zsh-only `whence -p dsh`; or relocating stable root slots (`runtime/harness-home/`, `runtime/gui.state`) under `runtime/state/`.
- **Why**: Breaks cross-shell bash/zsh onboarding (`env.sh` intercepts bare `dsh`) and churns dozens of dev-isolation scripts and tests with zero safety benefit.
- **Instead**: Auto-discover external `dsh` from `process.env.PATH` in Node tooling and govern `runtime/` via the explicit `## Runtime slot registry` in `docs/engineering/repo-hygiene.md` + `pnpm runtime:clean`.
- **Reopen when**: `tools/dev/env.sh` stops defining a shell function wrapper for `dsh`.
- **Origin**: `2026-11-28-cross-shell-onboarding-and-inner-loop`, `2026-12-03-runtime-slot-governance`

### <a id="r-056"></a>R-056 — Hand-editing generated `openspec/changes/archive/INDEX.md` or turning `OLDER_DRIFT` into a synthetic-example junk drawer
- **Seam**: `governance | gate`
- **Rejected**: Hand-editing `openspec/changes/archive/INDEX.md`, adding every synthetic probe/fixture path quoted in frozen cards to `OLDER_DRIFT`, or skipping fenced blocks inside `docs-links` (other than `diff` reverse patches).
- **Why**: Hand-edited archive indexes drift immediately; padding `OLDER_DRIFT` hides real retired paths; skipping `sh` code fences lets dead command paths slip through docs.
- **Instead**: Generate `INDEX.md` solely via `pnpm openspec:index`, ask git history (`everTracked`) whether a frozen token was ever tracked, and strip only `diff` reverse-patch fences in `docs-links`.
- **Reopen when**: never: generated-index and non-vacuous gate invariant.
- **Origin**: `2026-11-17-frozen-example-scope`, `2026-11-18-evidence-vs-prose`, `2026-10-30-openspec-status-audit` (Legacy: D50, D86)

### <a id="r-057"></a>R-057 — Hardcoding command/gate arrays in chaos tests or allowing unbounded nested research trees
- **Seam**: `testing | governance`
- **Rejected**: Hardcoding lists of CLI verbs or gates inside adversarial chaos tests instead of auto-enumerating `COMMANDS`/`GATES`, or allowing arbitrary nested subdirectories / single-file asset folders under `_backlog/research/<thread>/`.
- **Why**: Hardcoded test arrays silently miss newly added verbs and gates; unbounded research folder hierarchies degrade into an ungoverned `notes/` sprawl.
- **Instead**: Auto-enumerate `COMMANDS`/`GATES` in adversarial suites and close `_backlog/research/<thread>/` at one optional level (`candidates/`, `diagrams/`, `ux/` with >= 2 asset files), enforced by `checks/gates/research.ts`.
- **Reopen when**: A deliberate research-shelf schema change adds a new named group in `checks/gates/research.ts` and `_backlog/research/README.md`.
- **Origin**: `2026-11-23-adversarial-fs-matrix`, `2026-11-14-research-thread-depth`, `2026-10-30-research-shelf-gate` (Legacy: D87, D136)

### <a id="r-058"></a>R-058 — Reintroducing retired distribution vocabulary or gating `CHARTER.md` with verbose tables
- **Seam**: `governance`
- **Rejected**: Reintroducing retired vocabulary listed in `docs/glossary.md` (`checks/terms.ts`), or pasting verbose multi-column policy tables (such as the 5-rung evidence ladder) directly into `CHARTER.md`.
- **Why**: Retired vocabulary blurs DSH's six-axis distribution model; stuffing tables into `CHARTER.md` violates its role as a compact invariant index (`<= 135` lines in `doc-contract.spec.ts`).
- **Instead**: Keep `docs/glossary.md` as the sole coined/retired vocabulary ledger (`terms` gate) and keep `CHARTER.md` a concise index pointing each invariant to its owning doc and detector.
- **Reopen when**: never: vocabulary and disclosure-budget invariant (`CHARTER.md` §8).
- **Origin**: `2026-11-02-distribution-contract`, `2026-11-30-dsh-test-doctrine-internalization` (Legacy: D93, D149)

### <a id="r-061"></a>R-061 — Un-tiered local full-coverage closeout, cross-tree mutation locks blocking read-only checks, or hand-copied machine-derivable closeout fields
- **Seam**: `governance | testing`
- **Rejected**: Hardcoding un-tiered local `pnpm verify && pnpm test:coverage` in `verify:closeout`, holding a global lock across worktree-isolated mutation runs that aborts unrelated read-only `verify`/`test` runs, running `test:entry` tarball install redundantly beside `pack-install` in daily closeout, forcing pure `tools/`/`docs/` changes through `seam: gate` review, or hand-copying diff-derived `影响面`/`归属文件`/`实际跑了什么` fields into `tasks.md`.
- **Why**: Un-tiered full coverage turned small tool/doc closeouts into 5m04s waits; global locks poisoned parallel worktrees; duplicate installs and misclassified `tooling`/`docs` seams inflated closeout tail latency past 1.5h; hand-copied fields drifted repeatedly from git and receipt state.
- **Instead**: Route `pre-push`, `verify:closeout`, and `pnpm closeout` through the single `tools/dev/lane-router.ts` SSOT with byte-digest receipts in `runtime/cache/closeout-receipts/` (bypassed on `CI`/`--no-cache`, `doc-maps` stamped only by `test:spec`/`test`/`test:coverage`/`assertDocMapsGreen`), isolate concurrent worktrees via `pnpm wt` and per-PID report staging, lock mutation runs only for baseline writes, classify non-guarded `tooling`/`docs` changes cleanly, sync machine-derivable Delivery Record fields via `pnpm closeout -- --sync-record`, and monitor soft budgets via `pnpm probe:closeout`.
- **Reopen when**: never: tiered closeout, worktree isolation, and single-truth telemetry invariant (`docs/engineering/dev-loop.md`, `openspec/AGENTS.md`).
- **Origin**: `2026-12-22-closeout-isolation-and-lock-fix`, `2026-12-22-closeout-tier-unification-and-receipts`, `2026-12-22-closeout-orchestrator-and-review-flow`, `2026-12-22-closeout-metabolism-and-budget-guard`

### <a id="r-062"></a>R-062 — Free-form prose comment linters, wholesale `(BUG-NNN)` stripping, or unablated prompt-guardrail pruning
- **Seam**: `gate | governance`
- **Rejected**: Adding natural-language prose regex linters for code comments, adding a second prose comment style guide under `docs/`, stripping `HEAD`-resolvable `(BUG-NNN)` trace anchors, expanding `FORBIDDEN_SUPPRESSION` to zero-recurrence maintenance trees, or pruning shipped prompt/skill guardrails purely on static byte pressure without L3.5 `repeat >= 3` ablation.
- **Why**: Escape archaeology showed 0 code-comment escapes vs 22+ model-visible drift escapes; prose-regex linters cause high false-positive churn (`R-050`), stripping `(BUG-NNN)` destroys git-ledger provenance (`ledger.json` + `pnpm backlog:history`), and unablated prompt cuts risk silent behavioral regressions (`R-054`).
- **Instead**: Enforce only zero-false-positive AST stacked-JSDoc and closed ephemeral-token (`reviewer\d`, CI `run <id>`, stale `.mjs`) checks inside `checks/gates/static-shapes.ts`, use `vendor/dsh`'s `dsh-prose-standard` + `dsh-trim-cot-leakage` during code review, lock shipped prompt/fence parity in `tests/contracts/carrier-consistency.spec.ts`, and gate prompt slimming behind `T-034` + L3.5 `repeat >= 3` ablation.
- **Reopen when**: `T-034` fires with L3.5 `repeat >= 3` ablation evidence (`Mb = 0`, zero core-redline regression) for prompt slimming; never for free-form prose comment regexes (`R-050`).
- **Origin**: `code-ast-jsdoc-truth-and-doc-fact-sync`

### <a id="r-063"></a>R-063 — Layering fake-React `__CLIENT_INTERNALS` harnesses or `round<N>-*` test files beside real-React domain suites
- **Seam**: `testing | governance`
- **Rejected**: Maintaining or reviving fake-React hook dispatchers that monkey-patch React's private `__CLIENT_INTERNALS` (deleted `client-hooks.ts`), layering duplicate suites alongside `dsh-whole-client-*.vitest.ts`, or adding new fix-round-named test files (`tests/**/round<N>-*`).
- **Why**: Private React internals couple tests to framework implementation details instead of real DOM/React 19 behavior; stacking duplicate suites and `round<N>-*` dumps inflates maintenance cost while obscuring which domain contract owns a regression.
- **Instead**: Run client tests under real React 19 (`jsdom` + `tests/helpers/real-react.ts` or `tests/helpers/whole-client-harness.ts`), retire replaced helpers/duplicates atomically (`Replace, Don't Layer`), place new regression tests inside stable domain-contract suites, and freeze legacy `round<N>-*` files with `ROUND_TEST_ALLOWLIST` in `checks/gates/hygiene.ts` (count strictly non-increasing).
- **Reopen when**: never: real-entry testing and domain-organized suite invariant (`docs/engineering/testing.md`).
- **Origin**: `test-replace-dont-layer-retirement`

## Superseded

- none
