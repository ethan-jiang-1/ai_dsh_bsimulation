# Proposal: cockpit-route-contract-refusals

## Why

The cockpit's read routes were written one at a time, and each one grew its own
failure style. `/bizsim/final` refuses non-GET verbs and answers JSON codes;
`/bizsim/projection` answers every verb, including `DELETE`, with a `200`;
a damaged `state.json` becomes a raw V8 parser string in the response body; an
unreadable `deliverables/` throws out of the handler and the host turns it into
an empty `400`; one unreadable workspace fails the whole cases batch with an
errno as the `code`; a run set opened as a workspace answers "no cases"; a
`reset` that moved nothing answers `200`; the intake route echoes and persists
every converted document body; and the documented `run=<workspace>` form and
`--gate basis/sources` command do not work as written. Ten defects, one
contract family: **a route's response is a contract — a coded, portable refusal
or the documented payload, nothing in between.**

## 可观察断言

- 入口: `GET/POST/DELETE/OPTIONS /bizsim/projection`, `/bizsim/final`,
  `/bizsim/cases`, `/bizsim/run-settings`, `/bizsim/session/enter`,
  `/bizsim/intake/import` against the dev GUI, plus the shipped `bsim` CLI.
- 看到: a non-GET verb answers `405 method-not-allowed`; a damaged artifact
  answers a coded, artifact-named refusal with no parser text, errno, or
  absolute path; a mixed cases batch keeps the readable workspaces and degrades
  only the unreadable one; a linked single run resolves from a workspace-shaped
  `run`; a relative `run` is refused; a reset with no live agent refuses; the
  intake response and manifest carry metadata only; `bsim status <missing>`
  names the run; `bsim check --gate basis/sources` runs both gates.
- 反例: revert `runFrom`'s absolute-only guard and the relative-path test goes
  red; revert the projection catch and the raw-parser test goes red; revert the
  cases degrade and the mixed-batch test goes red; revert the ingest split and
  the manifest-metadata test goes red.

## What Changes

- `projectionRoute` gains a GET/HEAD guard and two coded refusals
  (`state-unreadable`, `projection-unreadable`) that log the real reason through
  `host/trace-log.ts`.
- `finalRoute` answers `unreadable-final` for any thrown read failure instead of
  letting the host emit an empty `400`.
- `runFrom` refuses relative values and resolves a single run (linked or not)
  from an absolute workspace-shaped value; `readWorkspace` names a run set and
  degrades an unreadable `runs` directory into its own row.
- `runSettingsRoute` answers a portable `400 settings-unreadable` and logs the
  parser/errno detail; `resetSessionWorkspace` refuses a session with no live
  agent (`no-live-agent`).
- `ingestToInbox` keeps the converted body in memory/on disk only; the response
  and manifest carry metadata.
- `bsim status` names a missing run before taking the lock; `runGate` accepts the
  documented `basis/sources` composite.
- 明确不做：不改变任何成功响应的字段或排序（除移除未声明的 `markdown`），
  不改 `vendor/dsh/`，不动 Cases 的卡片渲染，不改 CLI 的单门禁语义。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: adds the verb guard, the coded-portable refusal rule, the
  absolute-only `run` rule, the linked-single-run resolution, the run-set naming,
  the cases degrade rule, the reset refusal, and the metadata-only intake payload.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.ts`,
  `packages/bizsim-pack/src/cockpit/cases.ts`,
  `packages/bizsim-pack/src/host/workspace.ts`,
  `packages/bizsim-pack/src/lib/ingest.ts`,
  `packages/bizsim-pack/src/lib/check.ts`,
  `packages/bizsim-pack/src/lib/state.ts`,
  `checks/test/suite-census.json`,
  `tests/lib/cockpit/routes-contract-hardening.spec.ts`,
  `tests/lib/cockpit/routes-adversarial.spec.ts`,
  `tests/lib/cockpit/cockpit-cases.e2e.ts`,
  `tests/cli/commands-errors.spec.ts`
- Compatibility: every success body is unchanged except the removal of the
  undeclared `markdown` key from intake `files[]`; new `code` values are additive
  (`state-unreadable`, `projection-unreadable`, `unreadable-final`,
  `no-live-agent`, `runSet` row fields); no `vendor/dsh/` change; the client
  already classifies by `code` and reads no `markdown`.
- Acceptance: `pnpm typecheck`, `pnpm lint`, `pnpm verify:fast`,
  `pnpm test:spec`, plus the two new suites, and one live re-probe of the dev GUI.

## Decomposition

- source_issue: `BUG-643-projection-accepts-nonget-verbs`
- change_count: 1
- this_change: none
- carried_issues: `BUG-644-projection-raw-error-leak`,
  `BUG-645-final-route-empty-400`,
  `BUG-646-cases-batch-aborts-on-unreadable-workspace`,
  `BUG-647-cases-runset-answers-empty`,
  `BUG-648-run-settings-raw-error-leak`,
  `BUG-649-session-enter-reset-noop-200`,
  `BUG-650-intake-response-carries-markdown`,
  `BUG-651-workspace-run-404-linked-single-run`,
  `BUG-652-relative-run-path-served`,
  `BUG-653-bsim-status-missing-run-raw-enoent`,
  `BUG-654-run-playbook-check-gate-slash`
- why_this_many: one contract family — "a route response is a coded refusal or
  the documented payload" — applied to one owner file set; splitting it would
  land the same helper/refusal vocabulary ten times.
- not_split_because: the defects share `runFrom`, the refusal shape, and one
  regression suite; a per-bug split would leave half the routes answering raw
  errors while the other half is fixed.
- landing_order: `cockpit-route-contract-refusals`

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.ts`
- seam: protocol
- bounded question: How can every cockpit read route answer a coded, portable
  refusal and the documented payload without changing any success body?
- adjacent contracts: `cockpit/projection` spec, `host/workspace.ts`
  `enterSession`, `lib/ingest.ts` manifest, the `bsim` CLI usage.
- evidence seam: `tests/lib/cockpit/routes-contract-hardening.spec.ts` +
  `tests/lib/cockpit/routes-adversarial.spec.ts` + `tests/cli/commands-errors.spec.ts`
- not in scope: the client rendering of these codes, the Cases card visual
  redesign, and the `bizsim` gate semantics themselves.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface (`protocol` cluster; closeout review is `agent`).

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.ts`
- discovery entry: the read routes on the dev GUI plus the shipped `bsim` CLI
- earliest capture layer: the in-process route suite (`tests/lib/cockpit/routes-contract-hardening.spec.ts`) and the CLI suite (`tests/cli/commands-errors.spec.ts`)
