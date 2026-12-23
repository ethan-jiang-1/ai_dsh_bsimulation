# Proposal: round7-host-fences-and-session-lifecycle

## Why

Round 7 found 13 host runtime, fence, and session lifecycle defects (`BUG-1062..1074`: 4 P0, 9 P1):
- `BUG-1062` (P0): `apply_patch` Unicode NEL (`\u0085`) `ParseGap` bypasses `answersWriteDecision`, `evaluateLeadBoundary`, and `evaluateWorkerWrite` (including `panelist` multi-file smuggling).
- `BUG-1063` (P0): `runsIn()` silently drops symlinked case directories (`Dirent.isDirectory() === false`), failing open across shell/web egress and HITL write fences.
- `BUG-1064` (P0): `resolveRunForSession` and `sessionDirectoryOf` trust symlinked and cross-workspace `workingDirectory`.
- `BUG-1065` (P0): `recordPresentEvent` stamps `logs/present.jsonl` into foreign-workspace cases without checking workspace/view/subagent ownership.
- `BUG-1066` (P1): `resetSessionWorkspace` calls `workingDirectory.set` before marking reset, allowing synchronous `session-link` re-attachment.
- `BUG-1067` (P1): `enterDormantSession` returns success on `bind` takeover without calling `releaseOwnerForTakeover`.
- `BUG-1068` (P1): `classifyAskOptionText` misclassifies `"Adopt without revision"` / `"w/o revision"` as `non_adopt`, bypassing `h2AdoptGuardReason`.
- `BUG-1069` (P1): `restrictedSourceOf` treats non-array `basis/sources.json.sources` as empty, failing open on `shellEgressDecision`.
- `BUG-1070` (P1): `user-questions/request` answers headlessly for read-only view sessions and child subagents.
- `BUG-1071` (P1): `role-guard` `tools/result` release omits `str_replace_editor` and reverses `baseDir` precedence.
- `BUG-1072` (P1): `isHostResetSession` fails open (`false`) on unreadable reset mark (`EACCES`).
- `BUG-1073` (P1): `readOperatorAnswerBatch` performs bare bracket lookup `data.answers[question.id]`.
- `BUG-1074` (P1): `retry-breaker` `clearIfStateChanged` compares raw `stateRunDir`, resetting tripped breakers across symlink aliases.

## 可观察断言

- 入口: `installHostToolGuards`, `installPresentReceipts`, `installSessionLink`, `enterSession`, `user-questions/request`, `installRetryCircuitBreakerGuard`
- 看到: 全部 13 类 `ParseGap`/软链/跨 workspace/生命周期竞态/原型键/fail-open 漏洞均被确定性拦截或正确转移所有权
- 反例: 任一修复反向回退后，`tests/lib/host/round7-host-fences.spec.ts` 中对应的回归测试立刻变红

## What Changes

- Match `vendor/dsh` `parsePatch` Unicode `\p{White_Space}` trimming in `packages/bizsim-pack/src/host/trace-log.ts`.
- Treat symlinked `case-*` / marker-bearing entries under `runs/` as `unreadable: true`, enforce non-symlink + `runInsideWorkspace` in `resolveRunForSession` and `sessionDirectoryOf`, fail closed in `isHostResetSession`, mark reset before `service.set` in `resetSessionWorkspace`, and call `releaseOwnerForTakeover` in `enterDormantSession`.
- Enforce workspace containment and reject view/subagent callers in `packages/bizsim-pack/src/host/receipts.ts` and `packages/bizsim-pack/src/index.ts`.
- Fail closed on non-array `basis/sources.json.sources` and strip `without`/`w/o` in `packages/bizsim-pack/src/hitl/egress.ts`.
- Include `str_replace_editor` and match `evaluateGuardedInvocation` `baseDir` precedence in `packages/bizsim-pack/src/hitl/role-guard.ts`.
- Guard `data.answers[question.id]` with `Object.hasOwn` in `packages/bizsim-pack/src/hitl/answers.ts`.
- Canonicalize `runDir` in `packages/bizsim-pack/src/host/retry-breaker.ts` (`clearIfStateChanged`).
- 明确不做：不改动 `vendor/dsh/`、`scripts/bsim/`、`src/lib/`、`src/cockpit/`、`src/client/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/receipts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/hitl/answers.ts`, `packages/bizsim-pack/src/index.ts`
- Compatibility: conforms to existing `platform/host-boundary` and `agent/orchestration` requirements (`x-conforms-to`).
- Acceptance: `tests/lib/host/round7-host-fences.spec.ts` + `tests/hitl/` + `tests/lib/host/` + `pnpm typecheck` + `pnpm backlog:prove-red --batch` + independent subagent review.

## Decomposition

- source_issue: `BUG-1062-apply-patch-nel-whitespace-parsegap`
- change_count: 1
- this_change: none
- carried_issues: `BUG-1063-runs-in-drops-symlinked-case-dirs`, `BUG-1064-resolve-run-trusts-cross-workspace-and-symlink-wd`, `BUG-1065-cross-workspace-present-receipt-forgery`, `BUG-1066-reset-session-sync-relink-race`, `BUG-1067-dormant-bind-takeover-skips-owner-transfer`, `BUG-1068-h2-adopt-without-revision-guard-bypass`, `BUG-1069-shell-egress-non-array-sources-fail-open`, `BUG-1070-headless-hitl-answers-view-and-subagent`, `BUG-1071-panelist-verdict-wedge-str-replace-and-basedir`, `BUG-1072-reset-mark-unreadable-fails-open`, `BUG-1073-answers-proto-lookup`, `BUG-1074-retry-breaker-raw-path-resets-trip`
- why_this_many: All 13 defects share the host runtime fence and session lifecycle boundary (`src/host/`, `src/hitl/`, `src/index.ts`).
- not_split_because: One coherent host-boundary change minimizes OpenSpec overhead and keeps ownership strictly disjoint from Changes 3 and 4.
- landing_order: 2 of 4 in Round 7 remediation.

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/` and `packages/bizsim-pack/src/hitl/`
- seam: gate
- bounded question: Close all 13 host fence, ParseGap, cross-workspace isolation, and session lifecycle defects.
- adjacent contracts: CLI/lib/gates (Change 3) and cockpit/client (Change 4) untouched.
- evidence seam: `tests/lib/host/round7-host-fences.spec.ts` + `tests/hitl/` + `tests/lib/host/`.
- not in scope: `BUG-1075..1113`, `BUG-1128..1129`.
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/round7-host-fences-and-session-lifecycle`
- discovery entry: `pnpm test:spec`
- earliest capture layer: `spec`
