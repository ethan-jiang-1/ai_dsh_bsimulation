# Proposal: defect-class-recurrence-breaker

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

1. **The defect class has no stable key, so recurrence is invisible by construction.** Across the 243
   archived cards (BUG-878..1129, `opened` 2026-12-21..23) the `family` field carried 44 distinct
   values, 42 of them prefixed `round<N>-` and covering 201 cards. **No named family ever spanned two
   dates**; the word 复发 appears 0 times; 103 cards' permanent regressions live in 16 `roundN-`
   test files. "This mechanism was already patched" could be neither counted nor blocked.
2. **The same mechanism does recur across waves.** shell-guard `BUG-910` (12-21,
   `round3-shell-guard-bash-semantics`) and `BUG-981` (12-23, `round6-shell-guard-parsegap`) share one
   root cause; PDF `BUG-928` (12-21) and `BUG-1016` (12-23) share another.
3. **The recurrence rule was already written down and never landed.** 12-14 research demanded
   "同族 ≥2 次复发强升格 … 禁止只追加第 2 条字面 `.spec.ts`"; the `defect-family-loop` it built
   decayed within 24 hours (123/123 cards `family: none`) because the field had no mechanical
   consumer.
4. **The registries disagreed with the ledger.** `defect-families.json` registered 23 families with
   88 `bugs` entries while `escape-stats.byFamily` had grown 64 keys; "register every new family
   slug" was a prose duty in `docs/engineering/dev-loop.md`.

## 可观察断言

- 入口: `pnpm backlog:move <bug-card> --status 修就绪`, `pnpm probe:defect-class --card <bug-card>`,
  `pnpm probe:defect-class`, `pnpm probe:escape-rate -- --families`
- 看到: a ready bug card must name a **registered, wave-free** class and a `第几轮` that equals the
  ledger; round 2 demands `升格` or `局部补丁理由`; round 3 refuses a local patch and names the
  class-level alternatives; `probe:defect-class` prints each class's cards, rounds and defending
  assets, and `--card` prints the round the card must declare; `probe:escape-rate --families`
  reports the same classes.
- 反例: `family: round6-shell-guard-parsegap` → red (wave-scoped); `family: none` at `修就绪` → red;
  an unregistered slug → red; a registered row whose `label`/`owner`/`asset`/`status` is a
  placeholder → red; a `第几轮` the ledger contradicts → red; round 3 with `升格: none` → red;
  `升格资产` naming a file that does not exist → red; `family: unclassified` on a live card → red.

## What Changes

- Add `tools/backlog/defect-class.ts`: the class registry reader, the wave-free slug rule, the round
  ordinal (distinct `opened` dates), and `classGateErrors` — the single gate both `backlog:move` and
  the `openspec` gate call.
- Wire `classGateErrors` into `tools/backlog/move.ts` (`修就绪` / `已落修` / `已修`) and
  `checks/gates/openspec.ts` (`checkCardShape`, live bug cards only).
- Add `probes/analyze/defect-class.ts` (`show`): per-class cards / rounds / assets, plus `--card`
  printing the round a card must declare and `--slug` / `--json`.
- Make `probes/analyze/escape-rate.ts` resolve families through the same reader, so the class
  definition cannot drift between the report and the gate.
- Backfill `probes/analyze/defect-families.json` to 50 class rows and 331 `bugs` entries: the 243
  archived cards are mapped from each card's `## 根因` (37 classes, 29 spanning ≥2 dates), the three
  wave-named registered slugs are dropped, and no archived card is edited (R-050).
- Update the bug template, `openspec/methods/bug-fix.md` (step 4b), `_backlog/AGENTS.md`,
  `_backlog/bugs/README.md`, `docs/engineering/dev-loop.md`, `probes/analyze/README.md`, and add
  `probe:defect-class` to `package.json`.
- 明确不做：不改 `packages/bizsim-pack/src/`、不改 `vendor/dsh/`、不加第 33 道门禁
  （`GATE_LIST <= 32` 冻结）、不新增台账、不改任何归档卡正文、不把 `probe:escape-rate` 升成门禁、
  不做异厂商盲评、不把破壁验收或「降级自证」并入本变更。

## Capabilities

### New Capabilities

- none: repo governance only; no shipped product capability changes.

### Modified Capabilities

- none: `skip_specs: true`; the backlog/openspec tooling and their docs are repo-side, not an
  externally observable pack contract.

## Impact

- Owner files: `tools/backlog/{defect-class,move,card}.ts`, `tools/backlog/templates/bug.md`,
  `checks/gates/openspec.ts`, `probes/analyze/{defect-class,escape-rate}.ts`,
  `probes/analyze/defect-families.json`, `openspec/methods/bug-fix.md`, `_backlog/{AGENTS.md,bugs/README.md}`,
  `docs/engineering/dev-loop.md`, `probes/analyze/README.md`, `package.json`.
- Compatibility: archived cards are untouched; a live card that reaches `修就绪` now needs a
  registered class and a ledger-matching round. `调查中` still allows `family: none`.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:spec`,
  `pnpm openspec:check`, `pnpm probe:defect-class`, `pnpm probe:escape-rate -- --families`.

## Decomposition

- source_issue: `2026-12-23-defect-class-key-and-recurrence-breaker`
- change_count: 1
- this_change: defect-class-recurrence-breaker
- carried_issues: none
- why_this_many: one governance change over the backlog tooling, the class registry, and their docs;
  the key, the aggregator, and the judgement questions must land together or the key has no consumer
- not_split_because: a stable key without a consumer is exactly the failure this change exists to
  remove; the gate and the reader ship in the same commit
- landing_order: 1/1

## Change Focus

- primary owner: `tools/backlog/defect-class.ts`
- seam: tooling
- bounded question: can "this same mechanism was already patched" be made countable and enforceable
  at the two points where a bug card is ready and where it lands?
- adjacent contracts: `_backlog/AGENTS.md` guards, `openspec/methods/bug-fix.md`, `R-050` frozen
  archives, `GATE_LIST <= 32`
- evidence seam: `pnpm backlog:move` and `pnpm openspec:check` on a live card; `pnpm probe:defect-class`
- not in scope: product code, vendor, an LLM judge, cross-vendor review, doc ablation, the
  rule↔enforcer table (a separate issue)
- triggered policies: `openspec/policies/evidence-and-claims.md` (a claim must be checkable)

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- rejected_impact:

## Routing

- class: contract
- single home: `tools/backlog/defect-class.ts`
- discovery entry: `pnpm probe:defect-class --card <bug-card>`
- earliest capture layer: `backlog:move` at `修就绪` (before any fix change exists)
