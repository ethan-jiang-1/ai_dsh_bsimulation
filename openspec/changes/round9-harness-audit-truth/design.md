# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Context

<!-- Current owners, constraints, and touched DSH plugin plane(s):
     deterministic software plane | model-visible agent plane | both
     Run `pnpm openspec:rejected --domain <domain>` before authoring. -->
- Checked rejected: R-060 (do not extend the open-ended Bash emulator; fail closed on opaque paths), R-053/R-054 (do not relax baselines or gate on an n=1/uncalibrated judge), R-014/R-015 (do not add worker tool faces or resident prompt bulk). All affected domains checked: `platform`, `run`, `agent`, `repo`.
<!-- Optional when intentionally reopening an active rejected route (move to ## Superseded before archiving):
- Supersedes: R-NNN
-->

## Goals / Non-Goals

- Goal: make the shell role fence, baseline ratchet, lifecycle navigation, eval-hygiene predicate, and defect-class report judge the real surface and fail closed.
- Goal: keep the fixes local, test-first, and owned by existing modules; no new capability or second ledger.
- Non-goal: no `vendor/dsh` edits, no new worker tools, no live credentialed eval, no L4 human walkthrough, no new static Bash emulation cases.

## Decisions

<!-- Concrete mechanism choices and native DSH seams/slots used (iron law: never edit/patch/fork vendor/dsh; pin adjustments require explicit human instruction + upstream sync only) -->
- **Shell role fence:** reuse the existing `shellCommandTouchesProtected` traversal with an optional path matcher; the role guard passes a `caseTargetHits`-based worker-owned path predicate. Any non-read-only statement that mentions a worker-owned path is denied, including output targets of otherwise read-only heads (`git diff --output`, `tree -o`) and the `panel` ancestor directory. This uses the existing tokenizer and `classifyStatement`; it does not add `gzip` to a hand-maintained writer table.
- **Baseline base:** in GitHub Actions, explicit `BSIM_BASELINE_BASE` is the event’s pre-push SHA / PR base SHA (workflow env); without it CI uses `HEAD~1` and never `HEAD`. Missing CI base is an error. Local checkouts keep the pre-commit `HEAD` fallback.
- **Lifecycle:** full e2e found that `closed`+`draft_by_agent` is an intentional legacy repair state: `did-settlement.e2e` requires `bsim advance --to closed` to normalize it. The validator stays compatible with that repair path; `navigation.ts` now returns `deliver` only for `closed_unpublished` and returns `null` for the legacy/nonterminal closed state. The repair path, not a hard validator rejection, is the contract.
- **Eval:** `EXAM_LEAK_RE` gains the four missing exam words; enabled LLM judge manifests require matching `vendor`, `blind: true`, `orderSwap: true`, calibration, and an exact snapshot.
- **Class recurrence:** `defect-class` exposes `allTimeCount` (current cards + cold pruned rollup) beside on-disk `count`; round ≥2 cards require `前提证伪`; non-mutant escalation assets must be a test file under `tests/`.
- **Allowlist:** complexity debt entries require a `human:<name>` approver in both the gate and baseline guard.

<!-- UI/UX Contract (required when touching packages/bizsim-pack/src/client/** or src/cockpit/**):
## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | | | | | |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| e.g. @deepseek-ai/dsh-client-ui-primitives / sessions / conversation.blocks | | |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified
-->

## Guard Decision Table

<!-- Required when this change adds or changes a guard (any check that decides
     allow/deny); delete this section when no guard is touched. Fill all six
     cells, and add the symlink / unreadable-input rows for a governance guard.
     The reviewer falsifies every cell in the first review round, before
     reading the green tests. -->

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `evaluateHostToolGuard` worker-path matcher | no worker path: existing allow/deny unchanged | unknown writer / opaque syntax naming a worker path: deny | legacy case-relative path uses the same `caseTargetHits`; unreadable script stays fail-closed | new Lead bound to a case: same rule; `cat`/`head` stay allowed | same and cross-session cases come from `fenceScopeOf`; a sibling case path is still denied | repeat command: same denial, no state mutation |
| `checkBaselineGuard` | local checkout: HEAD fallback; CI: pre-push base | malformed/missing base in CI: error | static baseline shape unchanged for old files | PR base SHA / push `event.before` | new commit compares to previous; self-base is rejected | repeat run reads the same base; no cache |
| `phaseSkill` (closed lifecycle) | valid phase/status pair allowed | unknown enum still rejected by `validateState` | legacy closed+draft is accepted only for re-advance repair and returns `null` from the skill resolver | new `closed_unpublished` returns `deliver`; accepted returns `null` | session-independent | refusal leaves no mutation |
| `checkEvalHygiene` | clean prompt/files/path: allow | exam word or missing negative control: error | no change to existing clean cases | new `test/judge/score/candidate` prompt: error | sessionId and workspace path are scanned independently | pure function; same result |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `evaluateHostToolGuard` | `caseTargetHits` canonicalizes; a symlink resolving to a worker-owned path is denied | unreadable shell script stays fail-closed |
| `checkBaselineGuard` | no new symlink semantics; baseline JSON is read by the existing static path | missing/unreadable baseline is an existing error |
| `phaseSkill` | n/a: pure projection of a parsed state | n/a |
| `checkEvalHygiene` | n/a: in-memory strings | n/a |

## Alternatives

<!-- Real alternatives that lost and the failure each would cause; if none: `none: <reason>` -->
- Add `gzip`/`bzip2`/`zip` to `WRITER_HEADS` (rejected: R-060; the next unknown writer repeats the same class).
- Leave CI base as HEAD (rejected: push compares a commit with itself; pre-commit alone is not a CI proof).
- Keep `closed`+draft as deliverable (rejected: contradicts the documented repair contract; navigation would keep advising deliver).
- Require only same-family judge avoidance (rejected: no blind/order-swap guarantee; the manifest now states it).
- Promote to openspec/rejected/: no (existing-contract fixes; no new rejected route)

## Risks / Trade-offs

- Stricter shell denial may reject a read command that uses an unrecognized head to read a worker-owned path; the existing read-only classifier is the boundary and tests cover `cat`/`head`/`ls`/`grep`.
- A CI workflow that does not supply `BSIM_BASELINE_BASE` still gets `HEAD~1`; a multi-commit push should use the workflow env. The guard now reports `ci-previous` so the base is auditable.
- The validator deliberately still accepts a legacy closed+draft state so re-advance can repair it; the safety boundary is that `phaseSkill` no longer treats it as a deliverable action.
- Eval hygiene may reject a legitimate prompt that uses `test`/`score` in ordinary prose; this is deliberate for the evaluation surface and current 26 cases stay green.

## Migration Plan

<!-- Required when existing runs, profiles, or main spec identities move; otherwise `none` -->
none: no main spec identity, run schema, profile, or package artifact version changes.

## Open Questions

<!-- Optional: omit when none; never park a decision that changes spec, approach, or tasks -->
- none.
