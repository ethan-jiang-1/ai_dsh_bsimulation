# Design: round6-gates-protocol-and-cli-truth

## Context

- Deterministic software plane and model-visible agent plane (prompt/skill/scaffold parity in `BUG-1061`).
- Checked rejected: `R-050` (per-card `prove-red` + fix-only reverse patch), `R-060` (minimal scoped changes, no speculative abstraction). Checked `openspec/rejected/gates.md`, `openspec/rejected/protocol.md`, `openspec/rejected/lifecycle.md`.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-969` | Negated/contradictory unanimous support prose | Panel gate falsely passed | `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects negated and contradictory unanimous consensus prose` |
| `BUG-970` | Contradictory oppose/conditional prose | Panel gate falsely passed | `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects contradictory oppose and conditional consensus prose` |
| `BUG-971` | Reordered `DECISIONS.md` columns | `judgmentState` misread status column | `tests/lib/gates/round4-field-semantics.spec.ts` :: `judgmentState resolves status column by header after reorder` |
| `BUG-972` | Embedded alphanumeric prefixes (`AB-999`, `XSRC-999`, `ED-999`) | False-positive ID rejection | `tests/lib/gates/round4-field-semantics.spec.ts` :: `id extraction ignores embedded alphanumeric prefixes in prose` |
| `BUG-973` | All-placeholder `FINAL` Evidence map ref cells | Placeholder row passed gate | `tests/lib/gates/round4-field-semantics.spec.ts` :: `FINAL Evidence map rejects rows where all reference columns are placeholders` |
| `BUG-974` | Vacuous `unknown` owner/route or multiline placeholder `Objective` | `PLAN` gate passed | `tests/lib/gates/round4-field-semantics.spec.ts` :: `PLAN rejects vacuous unknown owner/route tokens and multiline Objective placeholders` |
| `BUG-975` | Reordered `Basis Items` columns | `basis` gate rejected valid table | `tests/lib/gates/round4-field-semantics.spec.ts` :: `basis gate accepts reordered Basis Items columns` |
| `BUG-976` | Question with `<` and `>` tokens | `readQuestion` stripped middle text | `tests/lib/gates/round4-field-semantics.spec.ts` :: `readQuestion preserves confirmed questions containing multiple angle-bracket tokens` |
| `BUG-977` | Hollow `crux.refs` or non-array `validation.conditions` | `validateBrief` accepted invalid brief | `tests/lib/gates/round2-brief-roundtrip.spec.ts` :: `validateBrief rejects hollow crux refs and non-array validation conditions` |
| `BUG-978` | Fence opening after `-->` on same line | `scanStructure` missed fence | `tests/lib/gates/grammar-combinatorial.spec.ts` :: `scanStructure opens a fence starting after an HTML comment closes on the same line` |
| `BUG-979` | Zero-width padded placeholder (`\u200BTBD\uFEFF`) | Bypassed placeholder check | `tests/lib/gates/bilingual-gates.spec.ts` :: `isPlaceholderText and brief gate reject zero-width padded placeholders` |
| `BUG-980` | `strong_oppose` with only negated `"No evidence"` in `## Unanswered` | Panel gate falsely passed | `tests/lib/gates/artifact-gates.spec.ts` :: `panel gate rejects strong_oppose when only negated evidence appears in Unanswered` |
| `BUG-997` | Foreign-watermark receipt pointing at pre-rerun event | `publishRun` falsely succeeded | `tests/lib/run/state-sequence-invariants.spec.ts` :: `publishRun refuses a foreign-watermark receipt referencing a pre-rerun event` |
| `BUG-998` | `seq: null` receipt with unreadable session log | `publishRun` falsely succeeded | `tests/lib/run/round1-protocol-evidence.spec.ts` :: `publishRun refuses a seq: null receipt even when the session log is unreadable` |
| `BUG-999` | `blocked` / `superseded` / `draft_by_agent` on v7-v12 | `publishRun` bypassed status guard | `tests/lib/run/round1-protocol-evidence.spec.ts` :: `publishRun refuses blocked and superseded runs across v7-v12` |
| `BUG-1000` | `blocked`/`superseded` or revoked `research_approve` | `research accept` mutated ledger | `tests/lib/method/research.e2e.ts` :: `research accept refuses blocked or superseded cases and revoked research_approve` |
| `BUG-1001` | `candidates` route on `stress_test` | `checkReview` drifted from `reviewRouteProblem` | `tests/lib/run/round1-protocol-evidence.spec.ts` :: `checkReview matches reviewRouteProblem for candidates on stress_test` |
| `BUG-1002` | Validated `manifest.pack` / `manifest.excluded` | `validateManifest` dropped fields | `tests/lib/case/case-export.spec.ts` :: `importCase preserves validated manifest pack and excluded metadata` |
| `BUG-1003` | Trailing-space filenames & duplicate entries | `readString` trimmed spaces; `buildTar` allowed dups | `tests/lib/case/case-tar.spec.ts` :: `tar round-trip preserves trailing spaces and buildTar rejects duplicate entries` |
| `BUG-1004` | Reordered `sources.json` keys / malformed `Sources` table | Digest drift / swallowed `GrammarError` | `tests/lib/run/round1-protocol-evidence.spec.ts` :: `basisDigest ignores sources.json key order and refuses malformed Sources tables` |
| `BUG-1005` | `cpSync` throws mid-directory | `rotateRunIterationDirs` failed rollback with `ENOTEMPTY` | `tests/contracts/defensive-coverage.spec.ts` :: `rotateRunIterationDirs rolls back all moved dirs when cpSync fails mid-directory` |
| `BUG-1006` | `writeRunSettings` direct call with `locale: null`/invalid | Closed `不修` (conflicts with pinned tests `run-settings.spec.ts:109`, `round1-protocol-evidence.spec.ts:354`, `routes-adversarial.spec.ts:761`; HTTP route already enforces 400) | n/a (`不修`) |
| `BUG-1007` | `trace --events/--write --json`, `brief --write --json` | Ignored `--json` and emitted prose | `tests/cli/commands.spec.ts` :: `trace --events/--write and brief --write honor --json or reject it explicitly` |
| `BUG-1008` | Unrelated ancestor with `runs` file or symlink | `resolveTarget`/`resolveWorkspace` crashed | `tests/lib/host/host-workspace.spec.ts` :: `ancestor workspace lookup skips unrelated ancestors with a non-directory or symlink runs` |
| `BUG-1009` | Deletion or audit failure in `purgeCase` | Wrote audit before delete / lost case on `ENOSPC` | `tests/lib/case/case-archive.spec.ts` :: `purgeCase does not record a completed purge audit when deletion fails` |
| `BUG-1010` | `routeExhausted === true` | `phaseSkill`/`reviewedGate`/`structure` emitted active skill/gate | `tests/lib/cockpit/reachability.spec.ts` :: `phaseSkill and reviewedGate return terminal none when routeExhausted is true` |
| `BUG-1011` | Post-`accept-pack` `assetsDigest` or `version` drift | `acceptedMatches` stayed `accepted` | `tests/lib/case/pack-id.spec.ts` :: `compareAgentPack applies the same identity tuple rule before and after accept-pack` |
| `BUG-1012` | `bsim adopt` non-`case-*` dir without `--slug` | Allowed unprefixed run dir | `tests/lib/case/adopt.spec.ts` :: `adopt refuses a non-case-* directory name when --slug is omitted` |
| `BUG-1013` | Symlinked empty `runDir` (item 2 fixed; item 1 deferred per pinned test `new-case.e2e.ts:149`) | Entered `create()` through symlink | `tests/lib/cockpit/new-case.e2e.ts` :: `runWithNewCaseReservation refuses symlinked empty dir before create()` |
| `BUG-1014` | Explicit `out: ''` or whitespace | `withExternalCaseOutput` fell back to default path | `tests/lib/case/case-export.spec.ts` :: `withExternalCaseOutput rejects explicit empty out instead of falling back` |
| `BUG-1015` | Duplicate flags, `--`, `--flag=val`, `--unknown --help` | Silent overwrite / false help exit 0 | `tests/cli/commands.spec.ts` :: `parseCommand rejects duplicate flags and handles --, --flag=val, and unknown flag before --help` |
| `BUG-1061` | Prompt/skill/scaffold/CLI drift vs runtime gates | Missing `validated_by`, `research_approve`, `comparisonSet`, H0 order, `PHASES.md` gates | `tests/checks/gates/surface-source.test.ts` :: `validator preset/skill name validated_by, decide usage matches DECISION_TYPES, and reference docs match phase-gates and multi-member PEV-C` |

## Goals / Non-Goals

- **Goals**: Close all 31 code/doc bugs cleanly with minimal, owner-local changes and per-card `prove-red` proofs; close `BUG-1006` honestly as `不修`.
- **Non-Goals**: Do not edit `vendor/dsh/`, do not weaken existing pinned contract tests, and do not touch `src/client/**` / `src/cockpit/**` (deferred to Change 5).

## Decisions

- **No import cycle between `gates/structure.ts` and `navigation.ts`**: `gates/structure.ts` imports `retryExhausted` directly from `../decisions.ts` instead of `routeExhausted` from `../navigation.ts` (since `navigation.ts` imports `./check.ts`).
- **Two-phase staged `purgeCase`**: `purgeCase` preflights `_audit.jsonl` via `openAuditAppend` (reusing `GrammarError(RULE.ATOMIC, ...)` error mapping), renames the archived case and sidecar to `.purge-<nonce>`, appends `_audit.jsonl`, restores both renames on any write error (e.g. `ENOSPC`), and removes the staged entries only after audit append succeeds.
- **`hasStrongOpposeH1Option`**: strips `## Unanswered` (and `Unanswered:` inline line) using JS-valid regex (`(?![\s\S])` instead of PCRE `\Z`), then strips negated `evidence`/`rerun`/`conditional` phrases before matching — keeping valid options in `## Conditions`, `## Dissent`, `## Consensus`, or trailing `H1 option:` lines.
- **Backward-compatible `acceptedMatches`**: enforces `name`, `version`, and `assets_digest` whenever present on `pack_accept` (`acceptPackForRun` emits `digest`, `behavior_digest`, `assets_digest`, and `version`), while preserving legacy records without `assets_digest` pinned by `tests/lib/case/pack-id.spec.ts:107`.
- **Test-only raw tar fixture builder**: `tests/helpers/raw-tar.ts` builds duplicate/case-colliding tar bytes purely for negative `readTar`/`importCase` tests so `buildTar` strictly rejects duplicates.
- **`BUG-1006` closed `不修`**: `run-settings.spec.ts:109`, `round1-protocol-evidence.spec.ts:354`, and `routes-adversarial.spec.ts:761` pin `writeRunSettings` preserving `locale` on `null`/invalid values while `routes.ts:694-705` already returns HTTP `400` on invalid locales.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `publishRun` receipt/status | rejects missing receipt | rejects `seq: null` even on unreadable log | rejects `blocked`/`superseded`/`draft_by_agent` v7-v12 | requires post-invalidation event | verifies receipt belongs to current session/watermark | re-present + retry succeeds |
| `purgeCase` audit & delete | requires `--yes` and `--id` | refuses non-regular / symlink `_audit.jsonl` | preserves legacy `G19: cannot append` messages | staged `.purge-*` rename before audit | n/a | audit write failure restores case intact |
| `acceptedMatches` pack identity | `false` when null | rejects mismatched `assets_digest`/`version`/`name` | legacy record without `assets_digest` keeps digest check | real `acceptPackForRun` tuple enforced strictly | n/a | re-run `accept-pack` after drift |
| `runWithNewCaseReservation` | creates fresh dir | refuses symlinked empty dir | item 1 (pre-existing empty dir removal) pinned by `new-case.e2e.ts:149` | cleans newly created dir on failure | n/a | retry succeeds once lock cleared |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `purgeCase` (`openAuditAppend`) | refuses symlinked `_audit.jsonl` (`O_NOFOLLOW`/`ELOOP`) | throws `G19: cannot append _audit.jsonl: ...` without deleting case |
| `runWithNewCaseReservation` | refuses symlinked `runDir` before `create()` | fails closed without touching target |
| `qualifiesAsWorkspace` / `resolveTarget` | skips unrelated ancestor symlinked `runs` | explicit target still throws `symlink-runs` / `runs-not-directory` |

## Alternatives

- Promote to openspec/rejected/: no (all fixes align with existing `openspec/specs/` requirements and `R-050`/`R-060`).

## Risks / Trade-offs

- `validator/preset.patch.yml` is near the 16500-byte ceiling; wording was tightened without dropping any required header (`validated_by`, `source_iteration`, `source_basis_digest`/`plan_digest`, `comparison_round`, `source_set`, `PLAN.md`, `## Hook results`, `## Findings`).

## Migration Plan

none (existing run bundles remain readable; `snapshots/surface/assembled.json` and `docs/reference/extension-catalog.generated.md` are regenerated with the pack).
