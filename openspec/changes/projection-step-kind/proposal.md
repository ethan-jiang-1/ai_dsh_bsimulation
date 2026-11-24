# Proposal: projection-step-kind

## Why

- `BUG-279`: `processEvidence` asked `caseFiles.exists`, so a *directory* named `basis/BASIS.md` (or a `panel/verdicts` that is a file) reported the step as `ran` — the cockpit claimed a step had run from a path that cannot hold the artifact.
- Shared contract: "this step ran" means a regular file (or a directory of entries), never merely a path.

## 可观察断言

- 入口: cockpit `GET /bizsim/projection`（`process.steps`）
- 看到: 某步的工件是目录/符号链接/特殊文件时该步报 `unreadable`（既非 `ran` 也非 `missing`）；正常案例五步的取值不变。
- 反例: 回退 `caseFiles.kind` 判定，`the process steps report unreadable, not ran, when an artifact is a directory` 立即变红。

## What Changes

- `packages/bizsim-pack/src/cockpit/projection.mjs`: `evidenceState` 用 `caseFiles.kind` 区分 file/dir，`processEvidence` 用它；`basis` 两步取并集。
- `tests/lib/cockpit/cockpit-process.spec.mjs`: 一个永久回归。
- 明确不做：不改步骤 id、不改客户端的取值渲染（`step.state` 是字符串，前端原样显示）、不改 `hasVerdict`/`hasIteration` 的条目判定。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: a process step's state is derived from the artifact's kind.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- Compatibility: a healthy run reports the same five states.
- Acceptance: the cockpit suites, `backlog:prove-red BUG-279`, `verify:fast`.

## Decomposition

- source_issue: `BUG-279-projection-steps-directory-ran`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one card, one invariant.
- not_split_because: one function family.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/projection.mjs`
- seam: state
- bounded question: Is "ran" derived from a regular artefact rather than a path?
- adjacent contracts: `caseFiles.kind`, `hasVerdict`, `hasIteration`.
- evidence seam: `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: the client rendering.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/projection.mjs`
- discovery entry: `tests/lib/cockpit/cockpit-process.spec.mjs`
- earliest capture layer: `tests/lib/cockpit/cockpit-process.spec.mjs` (`spec`)
