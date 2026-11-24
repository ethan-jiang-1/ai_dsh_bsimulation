# Proposal: regular-file-existence

## Why

- `BUG-258`: `checkStructure` asked `files.exists()` for each required case artifact. `exists` is `fs.existsSync`, which is true for a directory: a required path replaced by a directory either crashed the next read (`EISDIR` on `CURRENT.md`/`input/BP.md`) or passed the gate silently (the other seven paths were never read again).
- `BUG-269`: the cockpit consumers read artifacts through `decisionRows`/`latestDecision`/`comparisonSet` and rethrew anything that was not a `GrammarError`, so a `decisions/DECISIONS.md` that is a directory surfaced as a raw `EISDIR` out of `buildProjection`/`buildProcessDetail` (a 400/500 instead of a degraded payload).
- Shared contract: an artifact "exists" only as a regular file, and every consumer classifies a read failure as data (grammar violation or fs error), never a raw exception.

## 可观察断言

- 入口: `bsim check <run> --gate structure` 与 Cockpit 的 `/bizsim/projection`、process detail
- 看到: 必需工件被目录替换时，structure 门禁以 `ok: false` 点名 `<rel> is a directory, not a regular file`；`buildProjection`/`buildProcessDetail` 不抛异常，而是在 `errors` 里点名 `decisions/DECISIONS.md`；正常案例的输出不变。
- 反例: 若回退 `caseFiles.kind` 的必需文件循环或 `isArtifactReadError` 分类，`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/cockpit/cockpit-process.spec.mjs` 的对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/read.mjs`: add `caseFiles.kind(target)` (`file|dir|other|missing`) and `isArtifactReadError(error)` (grammar or fs error).
- `packages/bizsim-pack/src/lib/gates/structure.mjs`: the required-file loop uses `kind`, names a wrong type, and returns early so no downstream read crashes.
- `packages/bizsim-pack/src/cockpit/process.mjs` / `projection.mjs`: every ledger read (`parseHitl`, `comparisonSet`, `latestDecision`, `pendingHitl`, `refusal`) classifies an artifact error into the payload `errors`.
- `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`: one permanent regression per card.
- 明确不做：不改 `finalFile` 的 FINAL 语义、不改 `cases` 路由的 `row.error` 降级、不放宽任何门禁裁决。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-gates`: a required artifact exists only as a regular file.
- `cockpit`: a projection or process document degrades a directory artifact into an error row.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`, `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/cockpit/projection.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- Compatibility: every healthy case keeps its verdict and its payload bytes; only a wrong-type artifact changes behavior (fail closed, named).
- Acceptance: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs`, `backlog:prove-red` for both cards, `verify:fast`.

## Decomposition

- source_issue: `BUG-258-structure-directory-satisfies-required-file`
- change_count: 1
- this_change: none
- carried_issues: `BUG-269-cockpit-consumers-raw-eisdir`
- why_this_many: one contract family: artifact existence and readability are typed facts, shared by the gate and its consumers; 2 cards, one landing.
- not_split_because: the gate's `kind` check and the consumers' error classification are two readers of the same rule ("a directory is not an artifact"), and the read owner gains both helpers.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/read.mjs`, `packages/bizsim-pack/src/lib/gates/structure.mjs`
- seam: gate
- bounded question: Does every artifact reader treat a directory (or unreadable entry) as a named failure instead of "exists" or a raw throw?
- adjacent contracts: `finalFile`, `cases` route degradation, `basisStats`/`panelStats` collections.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- not in scope: the FINAL predicate, route-level status codes.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/read.mjs`
- discovery entry: `tests/lib/gates/artifact-gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/artifact-gates.spec.mjs` (`spec`)
