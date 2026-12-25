# Proposal: round9-harness-audit-truth

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

The round-9 read-only audit found four gate-truth holes that let a short-sighted
Agent either bypass a fence or misread a green result: an unmodelled shell
writer can delete worker-owned verdicts; the baseline ratchet compares HEAD
with itself on a GitHub push; `navigation` still offers `deliver` for a
legacy `closed`+`draft_by_agent` repair state; and the eval-hygiene predicate misses four exam words while
the optional LLM judge lacks a blind/order-swap declaration. The defect-class
report also reports two different counts for the same class because one reader
includes the cold pruned rollup and the other counts only on-disk cards; its
round gate has no premise-falsification field.

This change closes those holes at their shared truth seam: fail closed on the
real host surface, compare against a durable base, keep the legacy closed
repair path but stop calling it deliverable, and make eval/class claims falsifiable. The rejected-route
check read R-060 (no more open-ended static Bash emulation), R-053/R-054 (no
baseline relaxation, no n=1 judge), and R-014/R-015 (worker tools and resident
prompt budgets stay untouched).

## 可观察断言

- 入口: `evaluateHostToolGuard`, `bsim advance`, `pnpm verify`, `pnpm probe:eval -- --self-check`, `pnpm probe:defect-class --slug host-grammar-parsegap`
- 看到: an unknown shell writer naming a worker-owned artifact is denied, a push baseline relaxation compares to its previous commit, a closed legacy state stays repairable but is no longer offered as `deliver`, and eval/class hygiene predicates fail on their named negative cases.
- 反例: revert the `gzip` guard, the push base selection, the `phaseSkill` closed check, the `test` token, or the premise field; the corresponding new test goes red.

## What Changes

- `packages/bizsim-pack/src/hitl/egress.ts` + `role-guard.ts`: add an optional shell path matcher to the existing tokenizer/guard traversal; the Lead shell fence fails closed when a non-read-only statement names a worker-owned `panel/verdicts` or `pev/.../VALIDATE.md` path, including `--output=`/`-o` output flags on otherwise read-only heads and destructive moves of the `panel` ancestor directory. No new per-command parser case.
- `checks/quality/baseline-guard.ts` + `.github/workflows/release-canary.yml`: CI without a PR base compares to the pre-push commit (or `HEAD~1`), and an unresolvable CI base is an error; the workflow supplies `github.event.before` / PR base SHA.
- `packages/bizsim-pack/src/lib/navigation.ts`: `phaseSkill` returns `deliver` only for `closed_unpublished`; a legacy `closed`+`draft_by_agent` state stays accepted for the documented re-advance repair but is not actionable.
- `probes/eval/fixtures.ts` + `probes/eval/stats.ts`: add `test/judge/score/candidate` to exam-word hygiene; enabled LLM judges must declare matching vendor, `blind: true`, `orderSwap: true`, calibration, and an exact snapshot.
- `probes/analyze/defect-class.ts` + `tools/backlog/defect-class.ts`: expose `allTimeCount` alongside on-disk `count`; from round 2 require `前提证伪`, and require a test asset for non-mutant escalation.
- `checks/gates/complexity.ts` + `checks/quality/baseline-guard.ts` + budget JSON: complexity allowlist entries also need a `human:<name>` approver.
- 明确不做：不改 `vendor/dsh/`，不添加 worker preset 工具面，不再扩展 Bash 静态模拟器，不新增 capability，不伪造 live eval/L4，不放松任何 baseline。

## Capabilities

### New Capabilities

- none: this is existing-contract repair plus repo-tooling truth; no new capability is needed.

### Modified Capabilities

- none: `skip_specs: true` with the existing `platform/host-boundary` and `run/protocol` requirements recorded in `.openspec.yaml`; the product behavior is a stricter enforcement of those requirements, not a new requirement.

## Impact

- Owner files: `packages/bizsim-pack/src/hitl/{egress,role-guard}.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `probes/eval/{fixtures,stats}.ts`, `probes/analyze/defect-class.ts`, `checks/quality/baseline-guard.ts`, `checks/gates/complexity.ts`, `tools/backlog/defect-class.ts`, `.github/workflows/release-canary.yml`, and their tests.
- Compatibility: legacy closed repair stays accepted; only its navigation action and unmodelled worker-path writes / unapproved baseline relaxations become stricter; ordinary reads and legitimate CI bases keep their existing behavior.
- Acceptance: new red/green tests in `tests/hitl/round9-harness-audit.spec.ts` and the existing baseline/state/eval/defect-class suites; `pnpm verify` (32 gates PASS, one pre-existing archive warning); `pnpm probe:eval -- --self-check`.

## Decomposition

<!-- Bug cluster: carried_issues lists every member; why_this_many names the
     one contract family; not_split_because says why one landing. -->

- source_issue: `2026-12-25-round9-harness-audit-truth`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one round-9 harness truth maintenance change; all fixes are the same “fail closed on the real surface, not a proxy” contract family.
- not_split_because: splitting would separate the shared audit conclusion and force duplicate baseline/verification evidence across four tiny changes.
- landing_order: 1/1

## Change Focus

- primary owner: `checks/quality/baseline-guard.ts` + `packages/bizsim-pack/src/hitl/role-guard.ts`
- seam: gate
- bounded question: do the harness’s shell, baseline, lifecycle, eval, and recurrence predicates fail closed on the surface they claim to judge?
- adjacent contracts: `platform/host-boundary`, `run/protocol`, `agent/orchestration`
- evidence seam: `tests/hitl/round9-harness-audit.spec.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/analyze/defect-class.test.ts`
- not in scope: vendor changes, worker tool faces, live model eval, L4 human walkthrough
- triggered policies: `openspec/policies/agent-eval-and-harness.md`

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and `rejected_impact: R-NNN... | supersedes R-NNN | none: <reason>` resolving in openspec/rejected/. -->

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round9-harness-audit-truth/`
- discovery entry: `_backlog/issues/2026-12-25-round9-harness-audit-truth.md`
- earliest capture layer: in-process guard/validator tests; `pnpm verify` for gate integration
