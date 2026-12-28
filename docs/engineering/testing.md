# Testing policy

> Read when: you are choosing the evidence for a change, adding a suite, or
> deciding whether a green run proves anything.

Green means "the product was proven", not "the tests I wrote passed". Four rules
keep it meaningful; a test that cannot fail on its target regression is
decoration, not evidence.

## Lanes: the suffix declares the cost and the entry

| Lane | Suffix / path | Command | What it may do | Budget |
|---|---|---|---|---|
| spec | `*.spec.ts` | `pnpm test:spec` | in-process; no child process | milliseconds |
| e2e | `*.e2e.ts` | `pnpm test:e2e` | spawn the product or a script | seconds |
| entry | `*.entry.ts` | `pnpm test:entry` | real browser, host, or tarball | one per seam |
| checks | `tests/checks/**/*.test.ts` | `pnpm test:checks` | exercise the repository gates and maintenance tools; subject-grouped | seconds |

This is a CHARTER invariant (§11). The suffixes mirror DSH's vocabulary (`.spec`, `.e2e`, `.test` for its
`node --test` policy suites) and do not overlap: the name alone selects the
lane, without a runner. Future evidence keeps the same shape — `*.snapshot.ts`
for recorded replay, `*.expected.e2e.ts` for owner-local expected output,
`*.perf.ts` / `*.stress.ts` / `*.bench.ts` for diagnostics that never enter a
required lane. They are reserved names, not lanes, until the assets exist.

This table is the SSOT. `openspec/schemas/bizsim/schema.yaml` and the tasks
template project it into the landing contract, and
`tests/checks/test/lane-ssot.test.ts` fails if the three disagree.

The assembled surface is recorded from a clean tarball install
(`tsx checks/release/profile-smoke.ts --record-surface`) and checked by the
`pack-install` gate; its diff is reviewed, never auto-accepted. A recorded
replay turn needs a signed-in model and is carried by `recorded-turn-baseline`.

`pnpm test` runs every lane. The runner (`checks/test/run.ts`) is the only
entry: it discovers the tree, assigns each suite to exactly one lane, and refuses
an orphan, a lane with no owner, or a spec suite that spawns. Rename the
file — do not silence the runner. An empty lane is a visible state and must name
its owner. The entry lane has one tarball install; the client browser entry runs
in CI on every code push and PR via `client-and-mutants` (`probes/e2e/dom-replay.ts`), while `dsh-page` runs on UI/build changes and dispatch.

A suite that starts a child process is an `e2e` suite even when it lives under
`tests/lib/`. The directory names the subject; the suffix names the evidence.
The reverse is part of the grammar: an `.e2e.ts` suite that never starts one is
a misdeclaration.
`pnpm test` runs every lane; DSH's `pnpm test` runs its unit tier only, so
`pnpm test:spec` is the closer analogue there.

Cost profile: `pnpm test:spec` is the fast unit lane (~15s), whereas the entry
lane's tarball install plus the e2e CLI suites dominate `pnpm test` runtime.
The runner always caps the Vitest fork pool at `max(1, min(4, floor(cores / 2)))`
(`BSIM_TEST_WORKERS` overrides it) and runs it under POSIX `nice 10`: these
suites spawn bsim CLI / git / host children, and Vitest's default
`availableParallelism() - 1` forks starve the dev host and browser. The same
budget is the `vitest.config.ts` default for direct `vitest` invocations.
On a tree without a vendored Web build, set `DSH_BIN=/path/to/dsh` when exercising an external host binary. Use `pnpm test -- --list` for the live suite inventory and [evaluation](evaluation.md#clean-clone-baseline) for the clean-clone baseline.

Context cost (the bytes a preset shows the model) lives solely in
`snapshots/surface/assembled.json` → `sizes` (`totals.patchBytes`, per-preset `patchBytes`, `skillCatalogBytes`, and on-demand `skillBodyBytes`). A persona or description edit moves those numbers in the same
reviewed diff; do not duplicate volatile byte counts in prose.

## Which evidence for which change

The left column is what you changed, not which file you edited. One change can
cross rows; give each row its own evidence.

| Change | Minimum evidence | Assembly / entry evidence | Anti-pattern |
|---|---|---|---|
| pure logic / state machine | spec: boundaries, malformed input, exact limits | none | spawn `bsim` to test a function |
| a gate's predicate | spec + one negative case per rejection path | `bsim check` on a real run bundle | testing only the accepting input; an empty input passes |
| CLI command surface | e2e: exit code, stderr, file effects in a temp workspace | one real command through the tarball or entry lane | importing the handler and skipping the exit code |
| client UI (`src/client/**`) | spec + real DSH runtime (`SlotRegistry` + Cordis HMR `dispose()` in `dsh-plugin-lifecycle.spec.ts`, bundle patch in `dsh-bundle-composition.spec.ts`, 66-plugin whole-client `pnpm test:client:whole`); in-place real-React suites use `tests/helpers/real-react.ts` (zero fake-React harnesses, `R-063`) | model-free real-DOM geometry (`dom-replay.ts`: single-Chrome narrow-pane zero overflow + settings effect) + real browser entry (`dsh-page.ts` on demand) | asserting slots/effects only through fake React/fake `ctx`, or piling branch logic into full-stack browser E2E |
| preset / skill / scaffold (model-visible) | structure contract (YAML, description, inject) | assembled surface snapshot (`snapshots/surface/`) + human diff review | a regex over the prompt text |
| pack / install / release | `pack-artifact` (identity, digest, version) | `pack-install`: real tarball → real profile → doctor | testing install logic and claiming an install |
| a document grammar rule | a corpus document under `tests/fixtures/grammar/` (spec lane) | the rule id it must produce | a regex over raw gate text |
| docs / templates / process | doc gates (`docs-links`, `doc-maps`, `terms`, `doc-contract`) | shape gate (`openspec:check`) | running the full suite for one sentence |
| the tests / harness themselves | their own suite + one red-capable guard | none | changing the preload without proving it runs |

## Four rules

1. **Real entry.** Take the evidence from the shape that ships: the tarball, the
   real Loader, the real browser. A hand-mounted fixture proves the contract,
   not the entry — label it `accepted-contract consistency`.
2. **Verify the world.** Assert the file, the log, the durable state; a keyword
   on the agent's own report lets a cheating agent pass.
3. **Prove it red.** For a bug fix, apply the card's reverse patch and watch
   its named test fail (`pnpm backlog:prove-red <card>`); restore and watch it
   pass. A past red run is not reproducible, and a green test that was never red
   is decoration, not evidence.
4. **Visible skip.** A skipped case is a hole, not a pass. The runner fails a
   required lane when a case is skipped; an empty lane names its owner. The
   predicate that skips or exempts a case must be the *same* predicate the suite
   uses: a probe wider than the test exempts a file whose suite would have run,
   which is a silent hole dressed as green.
5. **Replace, Don't Layer (`R-063`).** Retire superseded harnesses and duplicate
   suites atomically instead of stacking parallel test layers. Client suites run
   on real React 19 (`jsdom` via `tests/helpers/real-react.ts` or
   `tests/helpers/whole-client-harness.ts`) — never monkey-patch private React
   `__CLIENT_INTERNALS`. Place new regression tests inside stable domain-contract
   suites; zero new `tests/**/round<N>-*` files are permitted (existing legacy
   files are ratcheted read-only in `checks/gates/hygiene.ts`).

## Fixture provenance: producer-shaped or fake green

A fixture that is not produced by the same serializer as the real producer is a
fake-green risk, not a test detail. Session events must carry DSH v4's
JSON-string `tool/call.data.arguments` (the object-arguments fixture is the
BUG-844 blind spot): write the JSONL, read it back, and only then feed the gate.
Build them with the shared `sessionHeader` / `toolCallEvent` /
`writeSessionEvents` / `readSessionEvents` helpers in
[tests/helpers/session-events.ts](../../tests/helpers/session-events.ts)
(`producerShapeErrors` flags non-string arguments); the golden and its
object-arguments counterexample live in
[tests/fixtures/session/README.md](../../tests/fixtures/session/README.md). If a
fixture cannot show it has the producer's shape, record it as a fake-green risk
instead of calling it coverage.

## Evidence ladder for the pack

The pack is a plugin: its production behavior is assembly plus a model turn, not
a function call. Five rungs name what each kind of asset can see, cheapest first.
A rung with no asset is allowed only when this table says so with `缺口:` — the
omission is then a reviewed decision instead of a silent gap.

| # | Rung | Sees | This repository's asset |
|---|---|---|---|
| 1 | 导出形态守卫 | the Loader drops the namespace, `inject` disappears, a default export shadows named ones | `tests/contracts/client-modules.spec.ts` (client), `tests/contracts/host-exports.spec.ts` (host) |
| 2 | 行为 spec | local rules, boundaries, error paths, exact limits | `tests/lib/run/phase-graph.spec.ts`, `tests/contracts/spec-trace.spec.ts`, `tests/hitl/hitl.spec.ts` |
| 3 | 注册生命周期 | a contribution outlives its fiber, a built-in is removed by dispose | `tests/contracts/dsh-plugin-lifecycle.spec.ts`, `tests/lib/host/dsh-agent-loop-host.spec.ts` |
| 4 | REAL composition | the plugin fails under the real Loader, a config flag never reaches its consumer, the published artifact cannot boot | `tests/contracts/dsh-loader-composition.spec.ts` (in-process real Loader), `tests/entry/pack-install.entry.ts`, the `pack-install` gate (tarball → profile → `--dump-config` → boot) |
| 5 | 组装转录 | the model never received the prompt/tool face, or the persisted transcript drifted | `snapshots/session/` (`lead-short` via `recorded-turn-replay.e2e.ts`, authored tool-call `lead-bsim-init` via `snapshot-scenarios.e2e.ts`; 缺口: live-recorded tool-calling turn `T-027`) |

Rungs 1–3 live in the `spec` lane. Rung 4 splits into the in-process Loader boot
and the tarball entry; rung 5 is keyless replay of a committed session log. An
asset that cannot be named at its rung is `accepted-contract consistency`, not a
deterministic proof — label it that way.

## Pick the lane by failure class

Start from what the change can break, not from which file moved: a `.md` preset,
a YAML row, and a test hook all change what ships. Read the table above as the
per-change answer, and apply three questions to the row you land in:

1. **What failure class is this?** Name the class, not the file — a schema, a
   prompt, a Loader row, a persisted log, a browser layout, a CLI exit code.
2. **What is the lowest lane that sees it?** One rung lower than that lane is
   blind by construction, and saying which rung is blind is the answer. A test
   that could have been a spec but sits in e2e pays seconds and buys nothing.
3. **What goes red when the class returns?** If nothing names a red-capable
   check, the lane was not chosen — it was guessed.

Every OpenSpec change records the answer in its Delivery Record: `失败类`,
`选层理由` (why not one rung lower), and `台阶` (1–5 from the ladder above, or
`n/a` for a change that aims at no rung). Write the negative control beside it.

## Explore at the top, demote the defense

**Finding a defect end-to-end does not mean the regression test belongs end-to-end.**
Live E2E exploration (isolated dev GUI + real Chrome + real cases, driven via `probes/e2e/cdp-harness.ts` to capture DOM geometry, `bizsim-host.jsonl`, workspace/settings disk files, and optional `--inspector` snapshots together) is a discovery radar for cross-layer failures that unit tests miss (CSS blowout, UI-vs-disk drift, DSH slot/chrome conflicts, async races). Once a real defect or blindspot is confirmed, demote the defense down the cheapest-real-seam ladder:

1. **Demote in strict order:** `*.spec.ts` (millisecond in-process logic, adversarial routes, read-only fixtures, targeted mutant) → model-free real-DOM geometry (`probes/e2e/dom-replay.ts`, only when the browser layout engine itself is the seam) → thin `*.e2e.ts` / `*.entry.ts` (CLI exit code, stderr, tarball install). Never leave exploratory browser or live-model scripts in blocking PR gates.
2. **Reuse `vendor/dsh` production runtimes instead of hand-rolling fakes:**
   - **Client slots, collapse & HMR lifecycle:** mount `lib/client.js` and `createClient` into real DSH `SlotRegistry` (`ui-renderer/lib/client.js`), `SlotCore` (`ui-slots`), and `@deepseek-ai/cordis` `Context` (`tests/contracts/dsh-plugin-lifecycle.spec.ts`); every host/client plugin registration must prove zero leaks on `fiber.dispose()`, clean withdrawal on host slot collapse, and automatic re-registration on redeclaration. Assert user-visible behavior (ARIA role, visible copy, state effects) rather than CSS class names or internal hook counts.
   - **Bundle / chrome-hiding composition:** compose `packages/bizsim-pack/cordis.patch.yml` over upstream DSH `base` + `web-app` bundles through real `cordis-plugin-include` (`applyEntryPatches` + `parseEntryYaml`, `tests/contracts/dsh-bundle-composition.spec.ts`) so upstream row renames fail in milliseconds.
   - **Whole-client / Remote escalation:** keep all new DSH client/host API calls verified against real `vendor/dsh` exports and signatures (`tests/contracts/dsh-client-contracts.spec.ts`), forbid inventing new fake `layout`/`inputActions`/`PRIMITIVES` stubs for UI/UX changes, and place cross-slot / interactive UI regressions in the whole-client domain suites (`tests/contracts/dsh-whole-client-*.vitest.ts`, enforced by `tools/dev/pre-push.ts`) using `vendor/dsh` `@deepseek-ai/dsh-client-test-runtime` (`TestClient.start`, including `TestClientOptions.access` interactive Cases/BizSim tab checks, closed-world slot occupancy, `SHIPPED_LOCALE_IDS` locale sync + zero-key-leak checks, cold-cache single-field `/pace`/`SettingsEntry` writes + 500 refusals, and deterministic `fast-check` state-machine fuzzing) + `@deepseek-ai/dsh-remote-mock`.
   - **Narrow-viewport geometry (`390px`):** any change to `contract/shell.tsx`, `decision/decision-studio.module.css`, `conversation.input.*`, or popovers must pass `pnpm test:page` (`probes/e2e/dom-replay.ts` `composerNarrow390`, `surfaceMatrix` across `390x820` + `1280x800`, and `anchoredPanels` dark+coarse edge-stress check, also targetable directly via `--only <view>`) mounts the shipped `client.js` bundle, live-clicks popovers, and verifies zero horizontal overflow, pairwise zero overlap, `elementFromPoint` top-layer hit-target occlusion, `--dsh-composer-side-clearance` dock-to-composer alignment (`evaluateDockAlignment`), popover viewport containment (`evaluatePopoverBounds`), error alert visibility (`evaluateErrorVisibility`), and interactive nesting freedom (`evaluateInteractiveNesting`).
   - **Host / model / hook / trace / recovery seams:** mock only the expensive outer boundary (LLM stream/network via `vendor/dsh` `dsh-llm-replay` with `childFiles`+`paceMs` multi-role routing in `tests/evidence/subagent-replay.e2e.ts`, `overrideFile` `hang`+`readyFile` barriers, `dsh-llm-mock-server` HTTP/SSE fault recovery + `summarizeSessionLog`/`diagnoseRun` closure in `tests/evidence/llm-fault-recovery.e2e.ts`, `dsh-tool-testkit`, or `dsh-agent-loop-testkit` with KV-cache prefix extension and dual-order `shutdown-drain`), pin live Host TypeScript modules directly against real `vendor/dsh` `.d.ts` contracts via `tests/contracts/dsh-host-contracts.spec.ts`, and lock model-visible preset tool sets via `tests/contracts/tool-parity.spec.ts`.
   - **Boundary stays intact:** `vendor/dsh` remains strictly read-only, and shipped `packages/bizsim-pack/` code never imports `vendor/dsh` (`host-boundary` gate).
3. **Browser determinism tripwires (DSH Web E2E discipline):** the thin real-browser checks that remain (`dom-replay.ts`, `dsh-page.ts`, exploratory probes) MUST fail on any uncaught `pageerror`, `web boot: warning` console diagnostic, or client SSE disconnect/gap-repair console warning (so auto-reconnect never masks a broken wire); forbid `networkidle` (SSE streams stay open) and bare `sleep()` waits — synchronize on observable DOM/network state or host `whenIdle()`; anchor interactions on ARIA roles, `data-*`, and visible text paired with authoritative host/disk state.
4. **Verify the world and kill a mutant:** UI toast/screenshot text never proves a write succeeded — assert the real file (`state.json`, `_run-settings.json`, session log). Every new high-value defense proves red→green via `prove-red` or a mutant in `checks/mutants/run.ts`.
5. **Eliminate repeated-spawn fixture tax:** `.e2e.ts` tests CLI entry contracts only. When multiple cases need the same CLI-prepared phase, clone one real-CLI template per process (`reviewedViaCli`) instead of spawning 6 child processes per test case.

## Class graduation and the exploratory exit

A change graduates a defect class only when it deletes the duplicated fact or
per-entry obligation that produced it — the check is `删掉了哪份事实副本或调用者
义务` (which second copy, or which hand-remembered duty, did the diff remove and
hand to one owner). A test that widens the corpus without deleting the copy is
exploration, not graduation.

Exploration ends at the class boundary, not at a card count or a timebox: when
the same mechanism has already yielded a sibling in the same class, stop probing,
name the copy/obligation, and open one carrier (issue → OpenSpec change) that
removes it. The closeout is the archived change plus its wiring mutant in
`checks/mutants/run.ts`; no new standing ledger or gate is added.

## Owner-pair witnesses

When one rule has two implementations (writer/reader, host/client, state/projection,
navigation/gate), one-side unit tests can both be green while the pair drifts.
Keep a shared-corpus witness for the pair and, when that pair changes, make the
corpus assert the same acceptance/value on both sides (or one explicit red case).
The current seed map:

| Owner pair | Witness |
|---|---|
| `computeMetric` ↔ `computeWhatIfMetric` | [owner-pair-parity.spec.ts](../../tests/contracts/owner-pair-parity.spec.ts) across `SHARED_FORMULAS` |
| `nextGate` ↔ `phaseGates` / structure gate line | [owner-pair-parity.spec.ts](../../tests/contracts/owner-pair-parity.spec.ts) across run types, phases, and schema versions; [on-demand.e2e.ts](../../tests/lib/run/on-demand.e2e.ts) for v8 structure |
| `writeBrief` → `checkBrief` | [round1-artifact-grammar-gates.spec.ts](../../tests/lib/gates/round1-artifact-grammar-gates.spec.ts) |
| shell guard ↔ `/bin/bash` | [bash-differential.e2e.ts](../../tests/hitl/bash-differential.e2e.ts) |
| protocol state ←→ CURRENT/gate/derived evidence | [round1-protocol-evidence.spec.ts](../../tests/lib/run/round1-protocol-evidence.spec.ts) |

This is a test-asset map, not a new registry or gate: add a witness where an
owner pair already has a suite; do not duplicate a rule into a table.

## State-sequence invariants

A one-command test can pass while the sequence around it is wrong (`rerun → present
→ publish`; `approve → reject → approve → block`). The asset
[state-sequence-invariants.spec.ts](../../tests/lib/run/state-sequence-invariants.spec.ts)
has three parts: a seeded walk over the real `TRANSITIONS` / `RUN_TYPES` tables
(covering run types, legacy v8, blocked/superseded terminals), the two named
command sequences, and a deterministic fault-injected `fast-check` PBT
(`seed: 20261221`, reusing `vendor/dsh`'s `fast-check`) covering `present_fresh`,
`rerun_normal`, `rerun_unreadable_home`, `corrupt_invalidation_marker`,
`pack_mismatch_refusal`, `attempt_publish`, `research_approve`, `research_reject`,
and `research_block`. After every
step, derived views are re-derived from authored state:
`CURRENT.md` equals `deriveCompass(runDir, state)`, `buildProjection(runDir)`
agrees with the state, `nextGate(state).gates` equals
`phaseGates(run_type, target, version)`, and the structure gate's Gate line is
re-derived. An invalidated receipt, corrupt marker, or approval must stop
working, and a refused command must leave state and artifacts unchanged (only
its `logs/checks.md` audit row may be appended).

## Guard decision table and hostile-artifact matrix

A change that adds or changes a guard fills the design's `Guard Decision Table`
(缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后
重试; a governance guard adds symlink and unreadable input) and the first review
round falsifies every cell before reading the green tests
([bug-fix method](../../openspec/methods/bug-fix.md)). The executable harness
[guard-contract.ts](../../tests/helpers/guard-contract.ts) (`assertGuardContract`)
turns those cells into runnable checks, exercised against live production guards
(`answersWriteDecision`, `webEgressDecision`, `checkAgentPack`,
`presentEvidenceInvalidation`) plus a fail-open negative control in
[guard-contract.spec.ts](../../tests/hitl/guard-contract.spec.ts). The shared
hostile-artifact matrix in
[hostile-artifact-matrix.spec.ts](../../tests/lib/gates/hostile-artifact-matrix.spec.ts)
first asserts its seeded reviewed case passes brief / final / PEV, then feeds one
bad artifact (state.json shapes, DECISION.json, DECISIONS.md, and FINAL.md /
ASSESSMENT.md as directories) to `runGate` for brief, final, PEV, and `all`: the
gates that consume the artifact return `{ok:false, errors}` naming it, and all
four stay total (no throw, no host path).

## Kill-rate baseline

`pnpm test:mutants` injects the canonical defect corpus registered in `checks/mutants/run.ts` (`pnpm test:mutants --list`, tracked in `checks/mutants/baseline.json` — covering grammar fence-blindness, header/table shape, path/symlink containment, transactional rollback, CLI flag coercion, shipped surface globs, and comment-marker escapes), runs the narrowest gate/CLI suite
that should notice each, and restores the file with `git checkout`. It refuses a
dirty tree and runs for pack/release changes at pre-push, in CI (`keyless`), and in `release:smoke`, not on every commit.

A survivor is a hole in the assets, not a product verdict: add a document under
`tests/fixtures/grammar/` or a case to the suite it names. Every registered mutant in `checks/mutants/baseline.json`
must be killed; the first baseline run was 7/10.

A selected mutant whose `suite` is missing or not a regular file is a
configuration error: the runner exits 2 before applying a mutation and writes no
report or `KILLED` row.

The `suite` must also be a `.spec.ts` / `.e2e.ts` suite in a known lane; a
README, JSON, or source module is a configuration error. `--only` needs a known
mutant id: a missing value or an unknown id exits 2 without running a mutation.
For targeted local iteration, opt-in `--files <p1,p2,...>` and `--changed-since <ref>`
filter `MUTANTS` by file (mutually exclusive with each other and `--only`, and
refused alongside `--record-baseline` so recorded baselines always cover every
defect; `--changed-since` matching zero mutated files exits 0 cleanly, while
`--files` matching zero mutants exits 2).

## Distribution check

`pnpm test` prints test time per lane at the end of a run. Read it as a question,
not a gate: a lane that dominates the run is where each added case costs the most
review time and flake surface. For every new `*.e2e.ts` suite, its header states
one line — `unit-blind-spot: <why the spec lane cannot see this>` — the same
sentence the OpenSpec `选层理由` asks for. Distribution is checked by review, not
by a threshold: a repo whose product is a CLI correctly carries a large e2e share,
and a ratio gate would invite splitting tests to fit a number.

## Defect escape attribution, baseline guard, and anti-flake rules

- **Defect escape attribution (`show`):** run `pnpm probe:escape-rate` (`--days`, `--json`) to inspect archived and live bug attribution (`## 本该红的检查`, `- 永久回归:`, escaped barriers, and lane share) instead of quoting static backlog counts or investing tests by gut feel.
- **Baseline anti-relaxation guard:** the registered `baseline-guard` gate in `pnpm verify` and the CLI (`pnpm check:baseline-guard [-- --base <ref>]`) compare the working tree against a base and guard `coverage-baseline.json`, `mutants/baseline.json`, `complexity-budget.json`, `lint-ruleset.baseline.json`, and `document-debt.baseline.json` against silent loosening (lowered branch floors, raised uncovered limits, mutant count drops/survivors, raised complexity debt, raised `maxPackLintAllow` / `errorSwallowCeilings`, or Oxlint override scope-glob removals / rule downgrades), while unconditionally rejecting any resurrection of the retired zero-debt `no-unknown-casts.baseline.json` file. The base resolves in this order: `BSIM_BASELINE_BASE`, the pull-request base CI fetched (`GITHUB_BASE_REF`, matched as `origin/<ref>`), then `HEAD`. Outside a git checkout the comparison cannot run and the gate emits a warning — under `--strict-warnings` that is still red, so "unrun" never reads as "pass". Any deliberate relaxation requires independent review and a recorded per-baseline grant `BSIM_ALLOW_BASELINE_RELAX="<baseline path>: <reason>"` (repeat with `;` for several baselines; an unknown path is an error), which downgrades only that baseline's delta findings to a warning (still red in strict mode).
- **Gate rule-set and red-proof ledgers:** `checks/quality/lint-ruleset.baseline.json` pins every Oxlint rule at its severity, so a silent `error` → `off` downgrade fails `pnpm test:checks` with the override, the rule, and both levels. `checks/quality/gate-red-proofs.json` names one exact test per `GATE_LIST` entry; registering a gate without a red proof, or pointing at a test title that does not exist, fails the same lane. Both ledgers are diffed against their source in both directions (missing entry and orphan entry are both red).
- **Non-empty test execution:** `checks/test/run.ts` asserts `executedTests > 0` on every non-empty run; an empty suite file or unmatched `--test-name-pattern` exits non-zero even if the runner reports zero failures.
- **Probe evidence independence & honest closeout:** Any probe cited as evidence MUST carry a committed `known-bad` fixture proving the probe itself fails on the defect class (a probe written inside a fix cannot serve as that fix's sole end-to-end proof). Delivery Records write `未执行的检查: none` only when every required full suite actually ran; otherwise they name each unrun required suite explicitly. A change whose `影响面` includes `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/` needs the content-addressed closeout receipt for the current `codeDigest` to prove `test:spec` and `test:e2e` (or `test`); run `pnpm verify:closeout` to record it, and note that a prose claim in `实际跑了什么` no longer satisfies the gate (CI / `--no-cache` skips the receipt check because digests are bypassed there). `pnpm verify` alone is structural and never counts as a test run. `pnpm verify:closeout` routes through `tools/dev/lane-router.ts` (avoiding duplicate `test:entry` tarball install on daily pack closeout; `--full` runs `verify --strict-warnings` + `test`).
- **Anti-flake iron law:** never hide flakiness with bare `sleep()` delays, blind retry loops, loosened assertions, or blanket serialization. Synchronize on observable DOM, filesystem, or host `whenIdle()` state and fix the race or deterministic boundary.

## UI/UX pre-merge verification contract

Any change touching `packages/bizsim-pack/src/client/**`, `packages/bizsim-pack/lib/client.js`, `src/cockpit/**`, or `locale/**` must clear five concrete real-seam checks before merge (never relying solely on fake-`ctx` unit stubs or screenshots):

1. **Real `vendor/dsh` client/host contract (`pnpm test:spec`, `pnpm typecheck`)**: `packages/bizsim-pack/tsconfig.client.json` compiles `packages/bizsim-pack/src/client/**` and `packages/bizsim-pack/src/shared/**` directly against real `vendor/dsh` `.d.ts` types via `pnpm typecheck`, while `tests/contracts/dsh-client-contracts.spec.ts` verifies every `dshIcon(...)`, `setStrictPrimitivesCheck(true)`, `PRIMITIVES.*`, recursive `SlotMap` registration, zero-allowlist AST-discovered client & `remote.*` service lookups (`ctx.get('<svc>')`, `export const inject`, and fake `.provide`/`get` handlers in whole-client tests), DSH client service call/arity (`layout`, `inputActions`, `sidebarRight`, `sidebarRightTabs`, `commandUi`, `shortcuts`, `uiWorkspace`, `conversation`, `blocks`, `sessions`, `workspaces`, `workspaceFiles`), and host `Config` schema against real read-only `vendor/dsh` sources, and `tests/contracts/dsh-host-contracts.spec.ts` compiles live host `.ts` modules (`src/index.ts`, `src/hitl/egress.ts`, `src/cockpit/routes.ts`) directly against `vendor/dsh` host `.d.ts` contracts (`PreToolDecision`, `WebRoute`, `WebServer`, `WorkingDirectoryService`, `WorkspaceController`, `InspectorService`).
2. **Cross-surface React parity & 66-plugin whole-client journeys (`pnpm test:spec`, `pnpm test:client:whole`, enforced for pack/UI changes in `pre-push`)**: `tests/contracts/cockpit-surface-parity.spec.ts` renders real disk case fixtures with real `react` + `react-dom/server` (`renderToStaticMarkup`) across `CaseCard`, `Brief`, `Decision Studio`, and `Process` in `zh` and `en` to enforce single-truth invariants and structural ARIA checks (`assertAccessibleMarkup`). `tests/contracts/dsh-whole-client-*.vitest.ts` and `tests/contracts/dsh-slot-runtime.vitest.ts` mount the real DSH `webApp` / `SlotTestRuntime` + BizSim bundle with real `SessionInputShell`, `conversation.blocks`, `RemoteMock`, and in-memory `registerCockpitRoutes` HTTP adapter (`fast-check` fuzzing). **Freeze rule:** do NOT add new fake-`ctx` (`makePluginCtx`) / fake-`elementReact` interactive UI tests in `tests/contracts/cockpit-*.spec.ts` (existing tests remain green; add interactive tests to `tests/contracts/dsh-whole-client-*.vitest.ts`, `tests/contracts/dsh-slot-runtime.vitest.ts`, or `probes/e2e/dom-replay.ts`, and SSR parity checks to `tests/contracts/cockpit-surface-parity.spec.ts`).
3. **Real-Chrome viewport, DSH input & focus geometry (`pnpm test:page`, path-scoped in `pre-push`)**: `probes/e2e/dom-replay.ts` (`composerNarrow390`, `surfaceMatrix` across `390x820` + `1280x800`, and `anchoredPanels` dark+coarse edge-stress check, also targetable directly via `--only <view>`) mounts the shipped `client.js` bundle, live-clicks popovers and tests the `SettingsTab` local `bsim-input` border geometry, degraded/HITL states, error visibility, interactive nesting freedom, and real CDP `Enter`/`Escape` keyboard focus retention with zero horizontal overflow and pairwise zero button overlap. `tools/dev/hooks/pre-push` automatically runs `pnpm test:page` whenever outgoing diffs touch `packages/bizsim-pack/(src/client|client|src/cockpit)/`.
4. **Bilingual copy & key completeness (`pnpm test:bilingual`)**: every shipped UI string ships `zh` + `en` together with zero leaked keys or raw error strings; `tests/contracts/cockpit-client.spec.ts` enforces canonical state/decision enum dictionary completeness and AST hardcoded-English UI literal checks outside bilingual dictionaries.
5. **Real-disk / host-state verification & multi-runner `prove-red`**: interactive settings/intake/session actions assert the authoritative host endpoint payload or disk file (`state.json`, `_run-settings.json`, inbox `manifest.json`), never only a UI toast; `pnpm backlog:prove-red` supports `.spec.ts`/`.e2e.ts`, `*.vitest.ts`, and `probes/e2e/dom-replay.ts --only <view>`. For a batch of cards, `pnpm backlog:prove-red --batch <card>...` (or `--cards-from <file>`) shares one worktree and one Vitest instance and still prints per-card RED→GREEN; single-card calls are unchanged.

**Strict Cordis context matrix (BUG-1200).** A client action that reaches a service outside the
plugin's `inject` list must read it through `ctx.get(name)`. A whole-client test that delegates
`ctx.get` to the real context, or hands the action a permissive fake ctx, is accepted-contract
consistency, not proof: the real Cordis Context throws `cannot get property "<name>" without
inject` on a direct property read. `tests/contracts/client-strict-context-matrix.spec.ts` is the
fast class-level witness — a Proxy that throws on any un-injected property — and should gain a row
when a client action starts reading a new service.

## Commands

```sh
pnpm test:spec      # the cheap lane while iterating
pnpm test:e2e       # the suites that spawn the product
pnpm verify:closeout # path-scoped closeout via lane-router.ts + byte-digest receipts (--full runs verify + test)
pnpm test           # all lanes, one process
pnpm test:mutants   # canonical defect kill-rate baseline (clean tree; CI/release)
pnpm test:coverage  # manual opt-in only (disabled in CI/local pipelines; checks/quality/coverage-baseline.json)
pnpm verify         # structure, pack, install, docs
pnpm check:baseline-guard -- --base HEAD   # diff baseline JSONs against a base ref
pnpm probe:escape-rate                     # read-only defect escape attribution ledger
```

## See also

- Run mechanics, the hermetic home, and the coverage scope: [tests/README](../../tests/README.md)
- The five acceptance faces and evidence classes: [evaluation](evaluation.md)
- Which test proves which requirement: [spec-trace](../reference/spec-trace.md)
