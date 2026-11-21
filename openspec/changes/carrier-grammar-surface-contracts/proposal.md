# Proposal: carrier-grammar-surface-contracts

## Why

`packages/bizsim-pack/src/lib/pack-id.mjs` and `checks/terms.mjs` each carry an
independent copy of `globToRegExp` + `walkPack` + `shippedFiles`, and the two have already
drifted: `terms.mjs` normalises `./` prefixes and expands bare directory entries while
`pack-id.mjs` does not, so a manifest edit that changes which files ship would move one
digest/scan and not the other (BUG-118/125/126 family).

`document.mjs` scans fences before comments and does not understand inline backtick code,
so an HTML comment that contains a fence marker triggers both an unclosed `G4` and a
swallowed `G21`, and an inline `` `<!--` `` opens a phantom `G21` comment. Finally, the
shipped carriers are only checked by ad-hoc per-bug regexes, so a real drift survived:
`presets/lead/skills/basis/SKILL.md` jumps straight to `advance --to simulated` without
ever advancing to `basis`, and `FINAL.template.md` ships `## Key judgments (D-*)`,
`## Expert panel: consensus, dissent, conditions`, and `## Red team: failure modes and
kill criteria` that the `final` gate's exact headings reject.

Card: [`2026-11-21-preventive-single-owners`](../../../_backlog/issues/2026-11-21-preventive-single-owners.md).

## 可观察断言

- 入口: `bsim` `pack` gate (`packages/bizsim-pack/src/lib/pack-id.mjs`), the `terms` gate (`checks/terms.mjs`), and every gate that reads a case document (`packages/bizsim-pack/src/lib/gates/*.mjs`).
- 看到: `pnpm pack --dry-run --json` and both consumers agree on the same shipped file set (dotfiles, bare directories, `./` prefixes, `!` exclusions included); a document whose HTML comment wraps a fence, or whose prose carries `` `<!--` ``, parses with no `G4`/`G21`; every non-terminal phase is `advance --to`-reachable from a shipped Lead skill and every gate template heading matches its gate constant.
- 反例: reintroducing a second `shippedFiles`/`walkPack`, reverting the comment/inline-code precedence in `document.mjs`, or deleting `advance --to basis` (or the `## Key judgments` heading) makes the differential matrix, the combinatorial grammar suite, the carrier-consistency contract, and the new mutants (`M16`, `M17`) fail red.

## What Changes

- `packages/bizsim-pack/src/lib/pack-id.mjs`: export one `shippedFiles(root, manifest)` (and the walk) that normalises `./`, expands bare directories, skips build residue, and applies ordered `!` exclusions; `checks/terms.mjs` imports it and deletes its own `globToRegExp`/`walkPack`/`shippedPackFiles`.
- `packages/bizsim-pack/src/lib/document.mjs`: one combined structure scan so an HTML comment takes precedence over a fence marker inside it and inline backtick code does not open a comment (`G21`); `scanFences`/`scanComments` keep their signatures.
- `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`: advance `--to basis` before authorizing, then `--to simulated`.
- `packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md`: align `Key judgments` / `Expert panel` / `Red team` headings with `V9_FINAL_SECTIONS`.
- Gate modules export their section constants (`final.mjs`, `plan.mjs`, `frame.mjs`, `panel.mjs`, `basis.mjs`) so one machine-derived contract can check every shipped carrier.
- `tests/`: a differential `shippedFiles` matrix vs `pnpm pack`, a combinatorial grammar suite, and a machine-derived `carrier-consistency` contract.
- `checks/mutants/run.mjs`: repair the two `INVALID` fence mutants (`M1`, `M2`) and add `M16` (`shippedFiles` wiring) and `M17` (inline-code/comment interaction).
- 明确不做：changing the CLI, cockpit routes/projection/client, `dsh-llm-replay`, or the release tarball layout beyond the shared surface owner.

## Capabilities

### New Capabilities

- none: both capabilities already exist.

### Modified Capabilities

- `run-gates`: the artifact grammar accepts a comment-wrapped fence and an inline-code comment marker without a phantom `G4`/`G21`.
- `distribution`: one `shippedFiles` owner shared by pack identity and the terms gate, and shipped carriers that name the phase and gate contract.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/terms.mjs`, `packages/bizsim-pack/src/lib/document.mjs`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/deliverables/FINAL.template.md`, `packages/bizsim-pack/src/lib/gates/{final,plan,frame,panel,basis}.mjs`, `tests/`, `checks/mutants/run.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md` (re-cut), `docs/spec-trace.md`.
- Compatibility: every existing digest stays stable for a manifest that already matches `pnpm pack` (the shared helper is the more correct of the two copies); grammar reads that never hit a comment-wrapped fence or inline `<!--` behave exactly as before.
- Acceptance: AC2, AC3, AC4, and the `run-gates`/`distribution` portions of AC7/AC8 from `2026-11-21-preventive-single-owners`; red-before-fix matrix/grammar/contract tests go green after implementation; `pnpm test`, `pnpm verify`, and `pnpm test:mutants` pass.

## Decomposition

- source_issue: `2026-11-21-preventive-single-owners`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: 按 OpenSpec 能力边界与单 change 门禁上限（最多 2 个 capability、4 条 delta requirement）切分为 3 个独立可落地的垂直切片：1) CLI 声明式边界（`deployment`+`run-protocol`）；2) 文法/载体/`shippedFiles` 契约（`run-gates`+`distribution`）；3) Cockpit 单一拥有者与客户端异步控制器（`cockpit`）。
- not_split_because: `pack-id`/`terms` 的共享 `shippedFiles`、`document.mjs` 文法组合与 `presets`/`scaffold` 跨载体契约共同定义“打包面 + 产物文法”这条单一拥有者链，拆开会让同一事实继续双写。
- landing_order: `cli-declarative-boundaries` (1/3) → `carrier-grammar-surface-contracts` (2/3) → `cockpit-single-owner` (3/3)

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/pack-id.mjs` and `packages/bizsim-pack/src/lib/document.mjs`
- seam: gate
- bounded question: Is there exactly one owner for the shipped surface, and does the grammar treat comments, fences, and inline code with the precedence a real carrier exercises?
- adjacent contracts: `distribution` `Pack identity records behavior and assets separately`; `run-gates` `A gate reads document structure, not fenced text`; `checks/mutants/run.mjs`.
- evidence seam: `pnpm pack --dry-run --json`, real gate reads through `runGate`, and the shipped skill/template carriers.
- not in scope: cockpit routes/projection/client, CLI flags, `dsh-llm-replay`, publish/release tarball layout.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/pack-id.mjs` (`shippedFiles`) + `packages/bizsim-pack/src/lib/document.mjs` (grammar)
- discovery entry: `packages/bizsim-pack/src/lib/pack-id.mjs`, `checks/terms.mjs`
- earliest capture layer: `shippedFiles` / `parseDocument` before any gate or digest reads a file
