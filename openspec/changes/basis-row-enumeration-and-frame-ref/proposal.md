# Proposal: basis-row-enumeration-and-frame-ref

## Why

- `BUG-254`: `packages/bizsim-pack/src/lib/gates/basis.mjs` validated the `status` enum but never `role`, `materiality`, or `use_mode`, while `checkRoute` matches `materiality === 'decision_critical'` and `checkFrameRef` matches the frame roles by exact string. A spelling variant (`Decision_Critical`, `Constraint`, `Base`) was neither rejected nor rule-triggering, so it silently disabled the rule it was meant to trigger.
- `BUG-255`: the same gate only enforced "a frame role needs a frame_ref" and "a non-empty frame_ref must resolve"; it never enforced the spec's other half — "other roles SHALL leave it empty" — so `role: bp_number` could carry a resolvable `FC-1` and pass.
- Shared contract: every Basis row (Markdown table row and `basis.json` item) declares `role`, `materiality`, and `use_mode` from closed enums, and carries `frame_ref` only when its role is a frame role.

## 可观察断言

- 入口: `bsim check <run> --gate basis` (`runGate(runDir, 'basis')`)
- 看到: `role`/`materiality`/`use_mode` 的枚举外取值被逐个命名报错（如 `B-002 has unknown materiality "Decision_Critical"`），枚举内取值继续 PASS；非 frame role 携带可解析 `frame_ref` 报 `B-002 has a frame_ref for role bp_number, which must be empty`。
- 反例: 若回退 `checkEnums` 或 `checkFrameRef` 的角色收口，`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/gates/frame-binding.spec.mjs` 的对应回归立即变红。

## What Changes

- `packages/bizsim-pack/src/lib/gates/basis.mjs`: add `ROLES`/`MATERIALITIES`/`USE_MODES` and `checkEnums`, called from the Markdown row loop and the `basis.json` item loop; `checkFrameRef` rejects a non-empty `frame_ref` whose role is not `constraint`/`decision_preference`.
- `tests/lib/gates/artifact-gates.spec.mjs` and `tests/lib/gates/frame-binding.spec.mjs`: one permanent regression per card.
- 明确不做：不改 `status` 的既有校验与路由规则、不改 `frame/GOAL.md` 的解析、不新增列或改 scaffold 形状。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `simulation-basis`: Basis rows declare a closed `role`/`materiality`/`use_mode`, and `frame_ref` is scoped to the frame roles.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- Compatibility: every legal enum value and every constraint/preference binding keeps passing; only a variant spelling or a surplus binding changes verdict.
- Acceptance: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/frame-binding.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs`, `backlog:prove-red` for `BUG-254` and `BUG-255`, `verify:fast`.

## Decomposition

- source_issue: `BUG-254-basis-enums-unvalidated-fail-open`
- change_count: 1
- this_change: none
- carried_issues: `BUG-255-basis-frame-ref-scoped-to-frame-roles`
- why_this_many: one contract family: a Basis row's declared role/materiality/use_mode are closed enums and frame_ref belongs only to frame roles; 2 cards, one landing.
- not_split_because: both gaps sit in the same three functions (`checkEnums` insertion points plus `checkFrameRef`) over the same two views (Markdown row and `basis.json` item); one gate, one review.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/basis.mjs`
- seam: gate
- bounded question: Does the basis gate reject every out-of-enum role/materiality/use_mode and every `frame_ref` on a non-frame role, on both views, while every legal value still passes?
- adjacent contracts: `checkRoute`, `checkFrameRef`, `simulation-basis` spec, `frame/GOAL.md` ids.
- evidence seam: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- not in scope: the `status` enum and routing rules; scaffold column changes.
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/gates/basis.mjs`
- discovery entry: `tests/lib/gates/artifact-gates.spec.mjs`
- earliest capture layer: `tests/lib/gates/artifact-gates.spec.mjs` (`spec`)
