# Proposal: round6-gates-protocol-and-cli-truth

## Why

Round 6 adversarial auditing filed 32 P0/P1 defects across the deterministic gate parsers, protocol/publish invariants, transactional case/archive operations, CLI flags/help contract, and model-facing prompt/skill/scaffold parity (`BUG-969..980`, `BUG-997..1015`, `BUG-1061`). Fixing them in one cohesive OpenSpec change eliminates silent gate bypasses, protocol drift, non-atomic rollback gaps, and prompt-runtime mismatches while preserving all existing pinned contract tests.

## 可观察断言

- 入口: `bsim check` / `bsim publish` / `bsim research accept` / `bsim trace --events|--write --json` / `bsim brief --write --json` / `bsim adopt` / `bsim purge` / `bsim --help`
- 看到: Gates reject negated/contradictory panel prose, vacuous placeholders, zero-width padding, and embedded IDs; `publishRun` refuses blocked/superseded, unreadable-log `seq: null`, and foreign-watermark receipts; `purgeCase` stages deletion before appending `_audit.jsonl`; `rotateRunIterationDirs` rolls back partial `cpSync` directories; `parseCommand` rejects duplicate flags and supports `--` and `--flag=val`; validator preset/skill, `decide.usage`, `EVIDENCE.md`, `start/SKILL.md`, and `PHASES.md` match live runtime contracts.
- 反例: Breaking any one of the 31 permanent regressions (per-card `pnpm backlog:prove-red` reverse patch) flips its named test red; `BUG-1006` is explicitly closed `不修` due to direct contradiction with pinned tests (`run-settings.spec.ts:109`, `round1-protocol-evidence.spec.ts:354`, `routes-adversarial.spec.ts:761`).

## What Changes

- **Cluster 4A — Gates, document grammar, brief readiness (`BUG-969..980`)**: harden panel unanimous/oppose/conditional negation and `strong_oppose` H1-option check (stripping `## Unanswered` and negated phrases); resolve `judgmentState` columns by header; bound `B-*`/`SRC-*`/`DEC-*`/`D-*` regexes against embedded prefixes; reject all-placeholder `FINAL` Evidence map rows; reject vacuous `unknown` owner/route and multiline `Objective` placeholders in `PLAN`; initialize `basis` markdown IDs alongside register rows; tighten `readQuestion` angle-bracket regex; reject hollow `crux.refs` and non-array `validation.conditions` in `brief-core`; detect fence open after same-line `-->`; strip zero-width format chars in `isPlaceholderText`.
- **Cluster 4B — Protocol, publish, archive/rollback, CLI (`BUG-997..1015`)**: enforce `afterInvalidation` on foreign-watermark receipts, reject `seq: null` when session log is unreadable, reject `blocked`/`superseded`/`draft_by_agent` across v7-v12 in `publishRun`; reject `blocked`/`superseded` and revoked `research_approve` in `research accept`; align `checkReview` with `reviewRouteProblem`; validate/preserve `manifest.pack` and `manifest.excluded`; preserve trailing spaces in `readString` and reject duplicate/colliding entries in `buildTar`; canonicalize `sources.json` key order and stop swallowing `GrammarError` in `digest.ts`; push `copied` before `cpSync` in `rotateRunIterationDirs`; honor `--json` on `trace --events`, `trace --write`, and `brief --write`; skip non-directory and symlinked `runs` ancestors in `resolveTarget`/`resolveWorkspace` and `qualifiesAsWorkspace`; stage `purgeCase` deletion before `appendAuditRecord` with rollback on write failure; honor `routeExhausted` in `phaseSkill`, `reviewedGate`, and `gates/structure.ts`; enforce identity tuple fields when present on `pack_accept` in `acceptedMatches`; refuse non-`case-*` names in `adopt` when `--slug` is omitted; guard symlinked empty `runDir` and track `createdRunDir` in `runWithNewCaseReservation`; reject explicit empty `out` in `withExternalCaseOutput`; reject duplicate flags and support `--`, `--flag=val`, and unknown-flag-before-`--help` in CLI parsing.
- **Cluster 4C — Prompt/skill/scaffold/CLI parity (`BUG-1061`)**: add `validated_by: validator` and required headers to validator preset (trimmed to stay within the 16500-byte ceiling) and `pev-validate/SKILL.md`; add `research_approve` to `decide.usage`; update `EVIDENCE.md` for multi-member `comparisonSet`; clarify Confirm recommended first / Stop last in `start/SKILL.md`; add `authorize`/`brief` gates to `PHASES.md`; regenerate `docs/reference/extension-catalog.generated.md` and `snapshots/surface/assembled.json`.
- 明确不做：不修改 `vendor/dsh/`；不弱化任何既有契约测试；`BUG-1006` 保留 `routes.ts` 的 HTTP `400` 校验并按既有测试契约（`run-settings.spec.ts:109`）关闭为 `不修`；`BUG-1011` 保留无 `assets_digest` 的遗留 `pack_accept` 兼容分支（`pack-id.spec.ts:107`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/{publish,brief-readiness,run-question,document,brief-core,case-export,case-tar,digest,write,workspace,case-ops,case-archive,navigation,pack-id,case-create}.ts`, `packages/bizsim-pack/src/lib/gates/{panel,final,assessment,sources,plan,basis,review,structure}.ts`, `packages/bizsim-pack/scripts/bsim/{args,cli-main}.ts`, `packages/bizsim-pack/scripts/bsim/commands/{research,ledger,brief,runs,adopt}.ts`, `packages/bizsim-pack/presets/{validator/preset.patch.yml,validator/skills/pev-validate/SKILL.md,lead/skills/start/SKILL.md}`, `packages/bizsim-pack/scaffold/templates/run/reference/{EVIDENCE,PHASES}.md`, `docs/reference/extension-catalog.generated.md`, `snapshots/surface/assembled.json`.
- Compatibility: preserves existing v7-v12 contracts and all pinned unit tests; `buildTar` duplicate check uses `tests/helpers/raw-tar.ts` only for negative `readTar`/`importCase` fixtures.
- Acceptance: 31 per-card `prove-red` RED→GREEN proofs + `BUG-1006` justified `不修` + `test:spec` + `test:e2e` + `typecheck` + `lint` + `openspec:check` + independent `research` subagent review.

## Decomposition

- source_issue: `BUG-1000-research-accept-blocked-revoked-approval`
- change_count: 1
- this_change: `round6-gates-protocol-and-cli-truth`
- carried_issues: `BUG-969-panel-unanimous-support-negation-bypass`, `BUG-970-panel-oppose-conditional-contradiction-bypass`, `BUG-971-brief-readiness-hardcoded-status-column`, `BUG-972-unbounded-id-regexes-false-reject-prose`, `BUG-973-final-evidence-map-placeholder-ref-columns`, `BUG-974-plan-unknown-placeholder-and-multiline-objective`, `BUG-975-basis-hardcoded-id-column-zero`, `BUG-976-run-question-greedy-angle-bracket-regex`, `BUG-977-brief-core-hollow-refs-and-non-array-conditions`, `BUG-978-document-comment-close-fence-open-desync`, `BUG-979-zero-width-space-placeholder-bypass`, `BUG-980-panel-strong-oppose-negated-no-evidence-pass`, `BUG-997-publish-foreign-watermark-receipt-bypass`, `BUG-998-publish-unreadable-log-null-seq-receipt`, `BUG-999-publish-v9-blocked-superseded-bypass`, `BUG-1001-check-review-stress-test-candidates-drift`, `BUG-1002-case-export-validate-manifest-drops-pack`, `BUG-1003-case-tar-trailing-space-and-build-dups`, `BUG-1004-digest-key-order-and-swallowed-grammar-error`, `BUG-1005-rotate-iteration-dirs-partial-cpsync-rollback`, `BUG-1007-cli-json-ignored-trace-brief-write`, `BUG-1008-ancestor-workspace-lookup-crashes-on-runs-file`, `BUG-1009-purge-case-writes-audit-before-delete`, `BUG-1010-navigation-ignores-route-exhausted`, `BUG-1011-pack-id-accepted-ignores-assets-drift`, `BUG-1012-adopt-allows-non-case-prefix-in-runs`, `BUG-1013-case-reservation-symlink-and-preexisting-empty-dir`, `BUG-1014-external-output-empty-string-fallback`, `BUG-1015-cli-parse-duplicate-flags-and-help-bypass`, `BUG-1061-prompt-skill-scaffold-runtime-drift`
- why_this_many: All 32 cards share the deterministic gate/protocol/CLI/lifecycle validation layer and ship cleanly as one cohesive Change 4 bundle.
- not_split_because: Keeping gates, protocol, CLI, and prompt-parity fixes together minimizes OpenSpec change overhead and ensures cross-owner parity (e.g. `navigation.ts` + `gates/structure.ts`, `phase-gates.ts` + `PHASES.md`, `ledger.ts` + `decide.usage`) lands atomically.
- landing_order: Change 4 of 5 (follows `round6-parser-and-math-hardening`; precedes `round6-cockpit-and-client-truth`).

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/` + `packages/bizsim-pack/scripts/bsim/` + `presets/` + `scaffold/`
- seam: gate
- bounded question: Do all deterministic gates, protocol guards, transactional archive/rotation helpers, CLI parsers, and model-facing docs agree on fail-closed behavior without breaking existing pinned contracts?
- adjacent contracts: `run/gates`, `run/protocol`, `run/lifecycle`, `surface-source`, `extension-catalog`
- evidence seam: Vitest spec/e2e + `backlog:prove-red` + `typecheck` + `lint` + `surface-source`
- not in scope: `src/client/**` and `src/cockpit/**` (Change 5: `round6-cockpit-and-client-truth`), `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round6-gates-protocol-and-cli-truth/`
- discovery entry: `pnpm verify`, `pnpm test:spec`, `pnpm test:e2e`
- earliest capture layer: `.spec.ts` / `.e2e.ts` / `tests/checks/gates/surface-source.test.ts`
