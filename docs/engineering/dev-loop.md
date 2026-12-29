# Dev loop

> Read when: you are about to change code, tests, or docs, or decide which carrier holds an intent.

## Inner loop

```text
check the scene -> narrow diff -> edit the owner -> run the minimum evidence
-> leave a gate/test/guardrail -> report only what ran
```

A delivery is one vertical slice: code/config + test + docs (current contract)
+ an `openspec/rejected/` entry when a durable rejected route passes admission.

When the user says "落地", this slice is what they mean. Writing an issue, a
research thread, or moving cards is 立项/交接, not a delivery; the one-line
definition is in `AGENTS.md`, and the archive shape check enforces it.

## Fast landing cadence

Keep the quality floor intact while cutting repeated full-matrix runs and multi-round rework:

1. **Tight iteration, single scoped closeout.** While editing, run only targeted `pnpm vitest run <file>`, `pnpm test:client:whole` (when touching `src/client/**`), and `pnpm verify:fast`. Run `pnpm verify:closeout` (path-scoped with content-addressed receipts) or `pnpm closeout -- --apply` once at closeout; reserve full `pnpm test` / `pnpm verify:ci` for release, cross-cutting core changes, or when `lane-router` selects `full`.
2. **Front-load contracts to land in one pass.** Before editing code, inspect real `vendor/dsh` exports, `openspec/specs/` + `openspec/rejected/`, doc-maps (`packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/client/README.md`, `tests/contracts/README.md`), and `pnpm catalog:gen` triggers so code, maps, and bilingual keys land together without rework loops.
3. **Reuse repo browser probes first.** For UI geometry and live DSH page behavior, run `pnpm test:page` (`probes/e2e/dom-replay.ts --only <view>`) and `pnpm test:page:dsh` (`probes/e2e/dsh-page.ts`) before authoring any one-off CDP script; keep task-specific sighting scripts minimal and targeted.
4. **Right-size OpenSpec cardinality and prose.** Default to **1** compact change per coherent feature (split into `N` only at independent capability, landing, or approval boundaries); write short, contract-dense `proposal`/`design`/`tasks`; use `0 change` or `skip_specs: true` / `--conforms-to` whenever external behavior is unchanged.
5. **Keep release settlements at release.** Leave `pnpm export-dist` and `pnpm test:mutants --record-baseline` for release/handoff (`--strict-release`); during daily work run targeted `pnpm test:mutants -- --changed-since HEAD` only when modifying a guarded seam.
6. **Keep local verification fast and cache-valid.** Agent shells inheriting `CI=1` silently disable `NODE_COMPILE_CACHE` and `runtime/cache/closeout-receipts/`; run local dev/closeout commands with `env -u CI` (and `BSIM_TEST_WORKERS=2` if a full 401-file run hits fork timeout contention). Finalize `tasks.md` and run `--review-packet` + dual-axis review *before* the single `verify:closeout` so late prose edits do not invalidate `docsDigest` receipts. Resolve workspace packages via `createRequire(package.json)` instead of scanning hardcoded version prefixes in `node_modules/.pnpm`.

## Worked example: docs-only, 0 changes

`packages/bizsim-pack/src/README.md` said "three read-only routes"; the code
registers seven. Fix the line, then run the narrow proof:

```sh
pnpm verify:fast   # docs-links/doc-maps/terms
pnpm test          # doc contracts
git diff --check
```

Why 0 changes: this is wording only; no requirement changed (see "When is a
change needed?"). The evidence is the diff plus those outputs, not a new doc.
This is the shape of a starter change: one owner, one narrow check, one fact.

## Local gate tiers

The same proof is not repeated at every step:

| Stage | Runs | Why |
|---|---|---|
| commit | `lint:staged` + `pnpm verify:commit` (`<2s` fast structural guardrails; full gates run at push/CI) | sub-second local commit cadence without sacrificing staged Oxlint, vendor, term, root, or baseline checks |
| push | `tools/dev/pre-push.ts` selects path-scoped local proof (no fixed wall-clock SLA; the 2026-12-21 macOS sample measured a pack slice at about 2 minutes): docs/contract → `verify:fast` + `test:docs`; checks/tools/probes + `_backlog`/`openspec` → `verify:fast` + `test:checks` (+ `test:docs` when prose also moved); tests/snapshots → `verify:fast` + `test`; root `package.json` scripts-only → `verify:fast` + `test:checks`; release/quality judge surface (`checks/release/`, `checks/quality/`, `checks/mutants/`, `tools/release/`) and `.github/` → `verify --strict-warnings` + `test:checks`; pack (`packages/bizsim-pack/**`) → `pnpm verify --strict-warnings` + `test:spec` + `test:client:whole` (+ `test:page` for UI); build/vendor/lock/coverage-input/unknown → `pnpm verify --strict-warnings` + `test:spec` + `test:checks` + `test:client:whole`. Opt in to the full CI matrix locally anytime via `pnpm verify:ci`. | fast push verification scoped to the changed surface; CI runs the full `test` + `test:mutants` matrix (`test:coverage` is disabled in CI/local pipelines) while local push still catches gate/spec/whole-client/DOM regressions before pushing. |
| CI | `changes` path router (`docs-only` runs `verify:fast --strict-warnings` + `test:docs` in `keyless`; code changes run `verify --strict-warnings` + `pnpm test` in `keyless` alongside parallel `client-and-mutants` running `dom-replay.ts` + `test:client:whole` + `test:mutants`, path-scoped `dsh-page`, tagged-cut `export-dist -- --check`, and optional `windows` canary; `test:coverage` disabled) | the macOS CI record (plus the optional Windows canary): full test suite, whole-client, mutants, and headless-browser included |

Release/handoff settlement (`pnpm export-dist` and `pnpm test:mutants --record-baseline`) is decoupled from daily pack edits and enforced at release/tag/handoff boundaries (`pnpm handoff`, `pnpm release:preflight`, tagged commits, or `pnpm verify --strict-release`). Whenever adding defensive `try/catch` or guard branches in shipped files, ship the fault-injection test (or delete unreachable dead alternatives) in the same change so `coverage-baseline.json` headroom is never silently consumed.

`pnpm verify` is a structure/static gate and does not run test lanes. For a
change whose `Delivery Record.影响面` touches `packages/bizsim-pack/src/` or
`packages/bizsim-pack/scripts/`, run `pnpm verify:closeout`
(`tools/dev/verify-closeout.ts`, backed by `tools/dev/lane-router.ts` and
content-addressed receipts in `runtime/cache/closeout-receipts/`) before
archiving: it scopes checks to the changed surface (`pack` runs
`verify --strict-warnings` + `test:spec` + `test:e2e`, plus `test:evidence` for
scaffold/evidence, `test:checks` for mixed checks/tools/release, and
`test:client:whole` + `test:page` for UI; `checks`/`docs` run `verify:fast` +
`test:checks`/`test:docs`; `--full` runs `verify --strict-warnings` +
`test`). `CI` truthy or `--no-cache` always bypasses receipts. For a checked
change whose `影响面` touches `packages/bizsim-pack/src/` or `scripts/`, the
closeout-shape gate requires the receipt for the current `codeDigest` to prove
`test:spec` + `test:e2e` (or `test`); a prose claim in `实际跑了什么` no longer
counts, and CI/`--no-cache` skips the receipt check. docs/tools-only changes
are exempt. CI retains the full `test` +
`test:mutants` matrix (`test:coverage` is disabled).

The full tarball install gate is `pack-install` in `pnpm verify`; `pnpm test --all`
also runs a separate entry-lane tarball install (`tests/entry/`). See
[tests/README](../../tests/README.md) for the test lanes. A fast verify records the
skipped gates and is not the full gate; do not report it as one.

DSH's rule is the opposite shape — pre-push runs only a typecheck, CI owns the
full matrix — because a large monorepo cannot afford a repeat per push. This repo
is small enough to run a local lane, but a full matrix on every prose edit is
waste; `tools/dev/pre-push.ts` keeps the full local proof for pack/build changes
and narrows docs/tooling/test-only changes. CI remains the full proof.
Both readings share one principle: **do not re-run a check that already passed
for the same tree, and never present a subset as the full gate.**

## Intent carriers

| Intent | Carrier | Lifecycle | Not |
|---|---|---|---|
| Unclear problem | `_backlog/issues/` | `推敲中` → `待落地` (or `需要人`) → `已结`; a decided `## Change map` at `待落地`; `review` recorded at close | spec |
| Long analysis / blueprint | `_backlog/research/` | `调研中` → `已定性`; archive the whole thread by directory | authority |
| Defect | `_backlog/bugs/` | `调查中` → `修就绪` → `已落修` → `已修` (+`不修`/`需要人`); `fix` names the change | change |
| Method | `openspec/methods/` | living; `issues-to-openspec` is the bridge | task queue |
| Revisit condition | `openspec/triggers.md` | active → fired/retired | decision |
| Capability contract | `openspec/specs/<cap>/spec.md` | current; changes only via archive | docs |
| Change proposal/design/tasks | `openspec/changes/<id>/` | proposed → applied → archived (convention; no stored field); manual `openspec/AGENTS.md` | backlog |
| Review record | card/title-page frontmatter | `review: agent|user|skipped`, `reviewed`, `reviewer`, `review_note`; a guard, not a state | state machine |
| Decision rationale | `openspec/changes/<id>/design.md` | change-scoped | architecture docs |
| Rejected routes & guardrails | `openspec/rejected/<domain>.md` | evaluated rejected routes, concrete failure reasons, and reopen conditions (`R-NNN`, <=35 KB/domain); [constitution](../../openspec/rejected/README.md) | positive spec copy or trivial bugfix notes |
| Current architecture/guide | `docs/architecture/`, `docs/distribution/`, `docs/engineering/` | now only | history |
| Product run | `<workspace>/runs/case-<slug>/` | gitignored data | docs |
| Run objective / cross-turn continuation | DSH goal (`create_goal`/`update_goal`) on the Lead session | active → complete/blocked; disarmed on resume/fork | phase/retry scheduler or business state |

A run has one goal created at the first human turn; H0/H1/H2 are in-turn gates; the trace gate requires the terminal goal at close. There is no `notes/` lifecycle directory and no `_backlog/plans/`.

## When is a change needed?

| Change | Carrier |
|---|---|
| Requirement-level behavior, preset/skill structure, run protocol, gates, schemas | `openspec/changes/<id>/` |
| Pure implementation, tests, wording, non-contract CI/tooling maintenance, or a decision | direct edit + itemized AC evidence; 0 changes. Formally routed maintenance contracts use 1 with `skip_specs: true` |
| Problem/analysis | `_backlog/issues/` or `_backlog/research/`; new cards with `pnpm backlog:new` |
| Durable rejected route | change `design.md` + promoted `R-NNN` entry in [openspec/rejected/](../../openspec/rejected/README.md) (only when admission passes) |

The card state machine is `_backlog/AGENTS.md`; the change lifecycle is
[`openspec/AGENTS.md`](../../openspec/AGENTS.md).

## Change cardinality

Default **1**; **pending** while the capability boundary is open; **0** for a
direct edit/decision; **N** only at capability/contract, landing, or review
boundaries. The owner, the split tests, and the `## Change map` fields live in
[`openspec/methods/issues-to-openspec.md`](../../openspec/methods/issues-to-openspec.md);
this guide links the rule instead of restating its parameters.

## Commands

```sh
pnpm verify
pnpm verify:closeout # path-scoped closeout via lane-router.ts + byte-digest receipts (--full runs verify + test)
pnpm test:spec       # the cheap lane while iterating
pnpm test            # all lanes before push
pnpm openspec:rejected --domain <d>  # active R-NNN guardrails + linked triggers
pnpm openspec:check          # the intent -> contract bridge alone
pnpm openspec:audit          # archived changes: no open box, four-field record
pnpm openspec:new <name> --issue <card-id> [--domain <d>]
pnpm openspec:archive <name> [--skip-specs] [--issue <card-id>] \
  [--close --review agent|user|skipped --reviewer <who> --note <why>]
pnpm openspec:index          # regenerate archive/INDEX.md after archive
pnpm backlog:new issue|bug|research --slug <slug>
pnpm backlog:reverse-patch <card-id> [--write]   # card-scoped reverse patch; --write refreshes the live fence
pnpm backlog:prove-red --batch <card-id>... [--write-cards]  # per-card RED then GREEN; identical patches share one apply
pnpm backlog:status          # live cards, next action, triggers, in-flight changes
pnpm backlog:move <id> --status <state> [--change <id>]... [--review ...]
pnpm research:archive <slug> [--dry-run] [--date YYYY-MM-DD]
pnpm bsim --help
```

## Evaluation faces

L0 structure, L1 mount (real Web session), L2 install (tarball), L3 domain
(keyless contracts), L4 delivery (real BP + human review). A green face never
compensates for a red one.

## Debug ladder

1. `pnpm dsh --profile <p> --dump-config` — is the row mounted with the config
   you think?
2. preset roster errors — fail-loud, read the reason.
3. real Web session — presets mount only there.
4. session log — `request/header.tools` is the tool-face truth.
5. replay/probe — only after the composition is proven.

## Closeout

Recommended sequence: **Checkpoint Commit → Review (`pnpm closeout -- --review-packet <change>`) → single scoped `pnpm closeout -- --apply` → atomic Archive** (so review blockers never trigger a second full closeout pass, and `tooling`/`docs` changes without guarded paths can skip independent review). The packet writes its reviewed `codeDigest` to `openspec/changes/<change>/review-binding.json`; `--apply` and `pnpm openspec:archive` both report `review expired` if the code moved since then (re-run the packet and re-review). Changes created on/after 2026-12-27 require a binding (missing -> run the packet); older changes without one are grandfathered. `--isolated` compares the committed-scope digest. CI/`--no-cache` never bypass this binding check:

`pnpm closeout -- --apply` is the default closeout entry. `pnpm openspec:archive <change> --issue <card> --close --review ...` remains legal. A successful change archive does not mean every carried card closed: carried `已落修` cards missing per-card RED/GREEN stay in `skippedCarried` and must be named as not closed. Do not inherit the primary card's note.

Closeout also covers backlog hygiene: the same operation archives the issue/bug with its change; separately, a research thread is archived once its last consumer is gone, via `pnpm research:archive <slug>` (mechanical `git mv` + banner + both indexes + relative links; `--dry-run` previews, re-runs are no-ops; it makes no research judgement). "收口 / 告一段落" is the user asking for this sweep; the owner is `_backlog/AGENTS.md`. Process one active OpenSpec change at a time, in `landing_order`, rather than opening the next before the previous archive.

A change whose `影响面` touches `packages/bizsim-pack/src/` or `packages/bizsim-pack/scripts/` still records `test:spec` + `test:e2e` on that change. There is no wave-closeout gate that lets one change skip those lanes because a sibling change already ran them.

- docs updated to now;
- `openspec/rejected/` reconciled (`Checked rejected:` / `Supersedes:` / `Promote to openspec/rejected/:`);
- run `pnpm closeout -- --sync-record <change>` to derive `影响面`, `归属文件`, `实际跑了什么` (verified receipts only), and `未执行的检查` without overwriting judgment fields;
- Delivery Record names the `验收面` and `证据等级`, and reconciles with the
  card's acceptance;
- tests/gates actually run (not "should pass") via `pnpm verify:closeout` or `pnpm closeout -- --apply` (telemetry appended to `runtime/reports/closeout/history.jsonl`);
- `pnpm test` green when you touched library code in CI/release (`--full`);
- every bug card's `family` is a registered defect class: mint the row with
  `label`/`owner`/`asset`/`status` in `probes/analyze/defect-families.json`
  **before** the card reaches `修就绪` (the gate refuses an unregistered or
  wave-scoped slug), and read its round with `pnpm probe:defect-class --card <id>`
  instead of guessing; `pnpm probe:escape-rate -- --families` reports the same
  classes;
- review recorded on the card (`review: agent|user|skipped` + `reviewed` +
  `reviewer` + `review_note`); `skipped` never written as verified;
- carried `已落修` bug cards close only with per-card `backlog:prove-red` RED/GREEN evidence (`R-050`), never inheriting the primary card's generic note;
- `skippedCarried` on closeout/archive stdout names carried cards that stayed live; a non-empty skip list is not "all closed";
- the card and its carrier archive in one closeout (`pnpm closeout -- --apply` or `pnpm openspec:archive <change> --issue <card> --close --review ...`), regenerating `INDEX.md` and checking `pnpm openspec:check`;
- when the archived change is superseded/amended or load-bearing,
  update `openspec/changes/archive/STATUS.md`; the gate audits its names,
  banners, `R-NNN` successors, and links.

## Feedback → test → trace

Observe → record a card → red test → fix → link the session → derived trace. The
artifact names, writers, and which one is authority live in
[traces-and-feedback](../architecture/traces-and-feedback.md).

## Rule metabolism, Stress-test & Strip, and KV Cache

Rules and prompt helpers decay as base models improve; every new instruction or
tool guard must justify its token cost and carry a retirement trigger. See
[agent-eval-and-harness](../../openspec/policies/agent-eval-and-harness.md).

- **Warrant and refute every rule.** Any new `AGENTS.md`, preset, or skill clause
  records the failure it prevents, its mechanical detector, and the condition under
  which it can be deleted. Root `AGENTS.md` is capped at the disclosure budget
  enforced by `checks/gates/process.ts` and `doc-contract.spec.ts`.
- **A rule with no detector is a countdown.** `CHARTER.md`'s rule ↔ enforcer
  column is derived, not written: `checks/gates/charter-detectors.ts` requires every
  invariant's `**Detector:**` line to name a registered gate, a `package.json`
  script, a repo path, or a `tests/` file — or to declare `无（<reason>）` on
  purpose. Read the column with `pnpm probe:rule-enforcement`. Two iron rules ride
  on it: a `无` rule that fails again must be **escalated in the same change**
  (name the layer that can carry it and why the harder one was impossible), and a
  rule the structure has made unnecessary must be **deleted in the same change**
  from `CHARTER.md` / `AGENTS.md` / the owning doc. Every change answers
  `Delivery Record.删除项` for the same reason: a round that only adds is a
  ratchet step, and saying so out loud is the point.
- **Stress-test & Strip.** On base-model upgrades or major skill edits, ablate legacy
  instruction crutches, verify with `pnpm probe:eval -- --self-check` and
  over-refusal counter-examples (`sec-counterexample-*`), and delete any rule whose
  removal causes zero regressions.
- **Periodic subtraction sweep (`T-028`).** At each minor release cut,
  `SUPPORTED_SCHEMA_MIN` bump, or when any capability hits a `T-028`
  capability-growth or delta threshold ([triggers.md](../../openspec/triggers.md) `T-028`), run a
  bounded subtraction pass across specs (`openspec list --specs --json` and
  `openspec validate --all --strict`), governance gates (`checks/gates/`), and
  test suites (remaining `ROUND_TEST_ALLOWLIST` entries and coverage/internal
  padding suites). Migrate every unique public-seam assertion to its owning domain
  suite first, delete obsolete clauses and retired files in the same change, and
  prove zero baseline relaxation with `pnpm test:mutants` and `baseline-guard`.
- **Output backpressure (`run-silent.sh`).** Wrap verbose test/verify runs in
  `bash tools/dev/run-silent.sh <label> <cmd...>`: exit `0` prints one short summary
  line; non-zero exits write full logs to `runtime/logs/<label>.log`, emit at most
  the trailing stderr tail with remediation context, and preserve exact exit codes.
- **Model Experience & KV Cache.** Keep static system prefixes deterministic (never
  inject runtime timestamps/UUIDs into static presets or `AGENTS.md`), inspect prompt
  weights and `>4KB` hotspots with `pnpm probe:surface-audit`, and lean on DSH native
  `spill-policy` + `compaction-tool-result-pruner` instead of duplicating truncation logic.

## See also

- Where facts live: [README](../README.md)
- The code map: [src/README](../../packages/bizsim-pack/src/README.md)
- Change lifecycle: [openspec/AGENTS.md](../../openspec/AGENTS.md)
- The bridge procedure: [issues-to-openspec](../../openspec/methods/issues-to-openspec.md)
- Acceptance faces: [evaluation](evaluation.md)
