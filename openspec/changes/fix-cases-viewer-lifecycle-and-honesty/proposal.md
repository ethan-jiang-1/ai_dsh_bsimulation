# Proposal: fix-cases-viewer-lifecycle-and-honesty

## Why

Round 2 DSH `0.2.2-rc.5` exploratory QA uncovered four P1 defects across Cases Hub viewer lifecycle, passive metadata, and readonly truthfulness (`BUG-621`, `BUG-622`, `BUG-623`, `BUG-624`):
1. Opening unlinked cases from `Cases` passed `view: false` (`mode: 'bind'`), leaking orphan blank viewer sessions in `workspace.json`, skipping immediate composer lock, and emitting spurious `session.link.pending` warnings.
2. `useCases` passive seeding omitted `run.question` (forcing placeholder text on sidebar hovers) and `dictionaries-{zh,en}.mjs` lacked `hitl.human_review`, leaking raw enum strings into UI tags and resume drafts.
3. `briefNotReady` ignored `props.readonly`, claiming "Simulation in progress" on historical dead readonly cases.
4. `Cases` empty state retained `bsim-cases-page--detail` when `selectedPath` lingered after cases cleared, `<section onKeyDown>` bypassed the host modal Escape guard, and `openSelected` lacked a stale-async generation guard.

## 可观察断言

- 入口: DSH 0.2.2 Web UI「案件」面板打开未关联案件、侧边栏悬停未点开会话、只读打开未完结历史案件、清空案件列表与弹窗按 Escape。
- 看到: 未关联案件以 `view: true` 打开并回收旧空白查看器；侧边栏悬停展示真实商业问题且无 `human_review` 裸词；只读未完结案件显示「简报还没准备好」而非「正在推进商业推演」；空态无残留两栏网格、弹窗按 Escape 不误关预览。
- 反例: 回退 `cases.mjs` / `store.mjs` / `dictionaries-*.mjs` / `brief.mjs` 对应行后，`cockpit-cases-client.spec.mjs` 与 `cockpit-client-surfaces.spec.mjs` 对应回归用例必须变红。

## What Changes

- Always pass `view: true` when opening cases from `Cases` (`openCase` already reuses live non-blank linked sessions before creating a transient viewer).
- Forward `question: run.question || null` in `useCases` passive seeding and add bilingual `hitl.human_review` keys to `dictionaries-zh.mjs` and `dictionaries-en.mjs`.
- Gate `briefNotReady` `isLive` on `!props.readonly`.
- Clear `selectedPath` when cases empty out, drop `bsim-cases-page--detail` from `wrapMaster`, share the host-overlay Escape guard in `<section onKeyDown>`, and guard `openSelected` with `openSeqRef` + `mountedRef`.
- 明确不做：不改后端 `retirePriorViewers` 或 `session-link` 协议，不改 DSH 原生会话列表组件，不触碰 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs`
- Compatibility: preserves live non-blank linked session reuse and all existing Cases/Brief contracts
- Acceptance: `cockpit-cases-client.spec.mjs`, `cockpit-client-surfaces.spec.mjs`, and `cockpit-client.spec.mjs` 79/79 green + `pnpm backlog:prove-red` RED→GREEN on `BUG-621..624`

## Decomposition

- source_issue: `BUG-621-unlinked-cases-open-leaks-orphan-viewers-and-skips-lock`
- change_count: 1
- this_change: none
- carried_issues: `BUG-622-passive-seed-drops-question-and-human-review-enum-leaks`, `BUG-623-readonly-not-ready-brief-lies-simulation-in-progress`, `BUG-624-cases-empty-state-split-grid-and-react-escape-modal-leak`
- why_this_many: one contract family covering Cases Hub viewer lifecycle, passive metadata hydration, readonly progress honesty, and Cases empty-state/keyboard isolation
- not_split_because: all four bugs belong to the Cases-to-readonly-viewer path and share one client bundle and contract test layer
- landing_order: 2 of 4 Round 2 bug-fix clusters

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/dictionaries-{zh,en}.mjs`
- seam: ui
- bounded question: ensure opening unlinked cases retires prior viewers, passive hover and HITL labels stay localized and complete, readonly briefs never claim live progress, and Cases empty-state/Escape/async races stay clean
- adjacent contracts: `cockpit/ui::Cases hub lists, groups, previews, and opens cases read-only`, `cockpit/ui::Every cockpit string is bilingual and key-complete`
- evidence seam: `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client-surfaces.spec.mjs` + `pnpm backlog:prove-red`
- not in scope: run-settings persistence, process/studio polling reactivity, dock CSS alignment
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `tests/contracts/cockpit-cases-client.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs`
