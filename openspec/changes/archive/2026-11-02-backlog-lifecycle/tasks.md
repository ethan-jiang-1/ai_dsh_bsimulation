# Tasks

## 1. Contract docs

- [x] 1.1 Write `_backlog/AGENTS.md` (five gates, three tracks, frontmatter, guards, review, commands).
- [x] 1.2 Write `openspec/AGENTS.md` (change lifecycle, artifact owners, review level, closeout).
- [x] 1.3 Add the root `Workflow` section, entry-chain rows, layout pointers, and commands.
- [x] 1.4 Update the three pool READMEs, `_backlog/README.md`, and the method (bridge only).
- [x] 1.5 Update `docs/design/60-intent-carriers.md`, `docs/guides/60-dev-loop.md`,
  `docs/00-index.md`, `CONTEXT-MAP.md`, `CHARTER.md` §7, `openspec/config.yaml`,
  `checks/README.md`.

## 2. Card model and scaffold

- [x] 2.1 Add `checks/backlog/frontmatter.mjs` and migrate `card.mjs` to frontmatter with a legacy fallback.
- [x] 2.2 Add `checks/backlog/templates/{issue,bug,research}.md`.
- [x] 2.3 Add `checks/backlog/new.mjs` and `pnpm backlog:new`; append the research index row.

## 3. Movement and gates

- [x] 3.1 Rewrite `checks/backlog/move.mjs`: three-track transitions, guards,
  `需要人`, review record, terminal auto-archive, research status.
- [x] 3.2 Update `checks/audit/backlog.mjs` with status/next action/research status.
- [x] 3.3 Update `checks/gates/openspec.mjs`: frontmatter shape, guards, review,
  source/carried statuses, terminal archive agreement.
- [x] 3.4 Update `checks/gates/research.mjs`: live title-page frontmatter/banner,
  material frontmatter, legacy archive fallback.
- [x] 3.5 Update `checks/gates/process.mjs`: both manuals, anchors, templates,
  doc budgets.
- [x] 3.6 Update `checks/openspec/new-change.mjs`: `待落地`/`修就绪`, link/fix only.
- [x] 3.7 Update `checks/openspec/archive-change.mjs`: `--close --review`,
  class validation, carried close, idempotence.

## 4. Migration

- [x] 4.1 Migrate the already-closed `2026-11-02-distribution-conformance` card to frontmatter and archive it with a recorded review.
- [x] 4.2 Review and close `2026-11-02-projection-404-empty-case` as `已修`.

## 5. Tests and closeout

- [x] 5.1 Add negative tests for frontmatter/status/guards/review/archive.
- [x] 5.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [x] 5.3 Add the D96 line and archive this change + card with `--close --review agent`.
- [x] 5.4 Run `pnpm openspec:index`, `pnpm verify`, `pnpm test` again.

## Delivery Record

- 外部行为: `_backlog` cards and research title pages carry frontmatter `status`;
  `backlog:new` scaffolds issue/bug/research from templates; `backlog:move`
  enforces the three-track five-gate transitions, `需要人`, review recording, and
  terminal archive; `openspec:new` links the card (sets a bug `fix`) without
  moving it; `openspec:archive --close --review` archives the change and closes/
  archives the card in one closeout. Two live cards migrated (distribution card
  archived, projection bug reviewed and archived); both local manuals, the root
  Workflow, the pool READMEs, the method, and the docs are updated.
- 影响面: `_backlog` (cards, AGENTS, READMEs, method), `openspec/AGENTS.md`, root
  `AGENTS.md`, `checks/backlog/*`, `checks/audit/backlog.mjs`,
  `checks/gates/{openspec,research,process}.mjs`,
  `checks/openspec/{new-change,archive-change}.mjs`, `package.json`,
  `docs/design/60-intent-carriers.md`, `docs/guides/60-dev-loop.md`,
  `docs/00-index.md`, `CONTEXT-MAP.md`, `CHARTER.md`, `openspec/config.yaml`,
  `checks/README.md`, `docs/decisions.md` (D96), and the affected tests.
- 实际跑了什么: `node --test --test-reporter=spec tests/installation/*.test.mjs
  tests/lib/*/*.test.mjs tests/contracts/*.test.mjs tests/checks/*.test.mjs
  tests/cli/*.test.mjs` → 852 pass, 0 fail; `node checks/verify/openspec.mjs` →
  PASS; `node checks/verify/verify.mjs` → 15 gates PASS; `node
  checks/audit/backlog.mjs` → live cards and next actions; `backlog:move` for the
  two live cards (distribution `已结` + archive; projection `已修` + archive).
- 未执行的检查: `pnpm test:coverage`; live page/model checks; release smoke.
  No page or model evidence is claimed by this change.

## Deviation Register

- The distribution card was already `已结` and its three changes were archived by
  a concurrent process while this change was in flight. It was migrated and
  archived with a recorded `review: agent` over the archived changes and the
  card's own evidence, not the planned `待落地` migration. Basis: the card state
  on disk; landing: `_backlog/_archive/issues/2026-11-02-distribution-conformance.md`.
- The decision is D96, not the planned D93: D93-D95 were taken by the concurrent
  distribution changes before this closeout. Basis: `docs/decisions.md`; landing:
  D96.
- The root disclosure budget moved from 130 to 140 total lines to hold the
  Workflow section; `_backlog/AGENTS.md` and `openspec/AGENTS.md` use a 55/60
  non-empty-line budget. Basis: the five-gate/three-track table plus the pointer
  map; landing: `tests/contracts/doc-contract.test.mjs` and `checkProcess`.
- Research archive remains `git mv` + two index rows: the live and archive index
  tables have different columns, so an automatic row move would drift. Basis:
  `_backlog/research/README.md`; landing: this change's manual and the research
  gate.
