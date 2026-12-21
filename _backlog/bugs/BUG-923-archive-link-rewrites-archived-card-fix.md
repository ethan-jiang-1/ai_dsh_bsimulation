---
status: 调查中
opened: 2026-12-21
severity: P1
source: contract
fix: none
family: none
---

# BUG-923: openspec:archive --issue (link-only) rewrites a frozen archived bug card's fix:

## 症状

_backlog/_archive/AGENTS.md — "History only, never current authority."; _backlog/AGENTS.md — "Archived cards keep the old header; the gate enforces live cards only."; tools/openspec/archive-change.ts — "`--issue` only links the card; `--close` requires a review record, archives the change, and closes/archives the card in the same closeout."

`openspec:archive change-b --issue <archived BUG-001>` without `--close` exits 0 (result closed:false) and rewrites the archived card's `fix:` from change-a to change-b. The card still says 已修 and its review note still names the old prove-red; the gate stays green. Observed beforeFix change-a → afterFix change-b; RESULT CONFIRMED.

## 根因

`closeout()` guards archived cards only inside `if (close && archivedCard(card))` (archive-change.ts L160, the BUG-871 patch). When `--issue` is passed without `--close`, the code falls through to `linkCard(root, { id: issue, change: id, date: today })` (L305). `linkCard()` (move.ts:520) finds cards in live and archived pools and sets `fix` via `setFrontmatter` with no archived-card check.

## 复现

`node_modules/.bin/tsx runtime/round3-hunt/dev-tooling/probe-archived-card-link.ts`

## 本该红的检查

`tests/checks/openspec/archive-change.test.ts` only exercises `--close` against archived cards (BUG-871 tests). No "link-only --issue must refuse an archived card" case.

## 修复编组

- 编组: solo
- 不并组: BUG-871 (same archived-card guard, link-only branch not covered)

## 修好判据

- 永久回归: tests/checks/openspec/archive-change.test.ts :: a link-only --issue refuses an archived card
- 必须保持：A live-card link and the --close path keep their existing behaviour.

## 红绿证据

未修（调查中）。

## 修复关联

- `tools/openspec/archive-change.ts`
- `tools/backlog/move.ts` (`linkCard`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

