# Design

## Context

- Plane touched: **deterministic software plane** metadata assets (`packages/bizsim-pack/icon.svg`, `packages/bizsim-pack/locale/{zh,en}.json`) plus repository root storefront documentation (`README.md`, `README.en.md`, `LICENSE`), visual assets (`docs/assets/`), and README/release contract checks. Zero changes to `packages/bizsim-pack/src/`, `presets/`, `scaffold/`, or `vendor/dsh/`.
- Checked rejected: R-001, R-002, R-003, R-012, R-039, R-040, R-042, R-047, R-049, R-058, R-059 (`platform`, `cockpit`, `repo` domains queried via `openspec:new`).

## Goals / Non-Goals

- **Goals**:
  1. Unify visual identity on the client Compass motif (`BizSimMark` in `packages/bizsim-pack/src/client/contract/brand.tsx`) across `icon.svg` and light/dark README Hero SVGs.
  2. Replace outdated November 2026 screenshots (including retired `R-039` UI) with four crisp, redacted Chinese Web UI captures from the bundled `cafe-payback` specimen.
  3. Ship a Chinese primary `README.md` and complete English `README.en.md` built on Style A (product landing) + Style C (`Why` & governed-run flow) + Style B (install guardrails), preserving every existing anchor (`#install-in-five-minutes`, `#status`), release-status marker, command subset, and non-numeric inventory rule.
  4. Register root `LICENSE` and `README.en.md` in `docs/engineering/repo-hygiene.md#root-layout-registry` (`human:2026-12-28`) and keep `docs/assets/` as the sole asset location (already allowed by `hygiene.ts`).
- **Non-Goals**:
  - Re-cutting tagged `0.7.3` tarball or mutating `_dist/安装手册.md` / `checks/release/artifact-manifest.json` (`R-012`).
  - Adding a new top-level `assets/` directory.
  - Generating `640×300` plugin-market preview SVGs before registry publication (`T-024`).
  - Editing `packages/bizsim-pack/README.md` beyond keeping its existing contracts green.

## Decisions

1. **Chinese primary `README.md` + English `README.en.md`**: Matches the human owner's explicit decision (#1). Explicit HTML anchors `<a id="install-in-five-minutes"></a>` and `<a id="status"></a>` on the Chinese headings keep all existing `README.md#...` links resolving cleanly in both GitHub and `checks/gates/docs-links.ts`.
2. **Compass emblem single source**: Redraw `packages/bizsim-pack/icon.svg` (`64×64` geometric SVG, navy rounded square `#0f172a`→`#1e293b`, ring + ticks, `#38bdf8` north pointer, `#e2e8f0` south pointer, `#fbbf24` center pivot) and derive `docs/assets/hero-light.svg` / `hero-dark.svg` from the exact same geometry. Sync `locale/{zh,en}.json` `meta.title` to `商业推演 · BizSim` / `BizSim`.
3. **Reuse `docs/assets/`**: Already in `checks/gates/hygiene.ts#IMAGE_ALLOWED`, avoiding an unnecessary new root directory while keeping the repo root clean.
4. **Honest `0.7.3` tarball installation**: Every fenced `dsh`/`bsim`/`cli.mjs` command in both READMEs stays a strict subset of `_dist/安装手册.md`, preserving `readme-manual-commands.spec.ts` and avoiding unverified npm commands (`T-024`).
5. **Disclosure budget calibration**: Raise only `README.md` and `README.en.md` to `360` lines in `tests/contracts/doc-contract.spec.ts` while leaving `AGENTS.md` (`100`), `CHARTER.md` (`135`), `CONTEXT-MAP.md` (`80`), and `docs/README.md` (`130`) untouched.

## Alternatives

- **English primary `README.md` + `README.zh.md`**: Would require zero test changes, but rejected per human decision #1 selecting Chinese primary `README.md`.
- **New root `assets/` directory**: Would add permanent root furniture despite `docs/assets/` already being tracked and allowlisted in `hygiene.ts`.
- **Re-cutting `0.7.3` tarball immediately after `icon.svg`/`locale` edits**: Rejected by `R-012`; updated pack assets settle on the next release bump (`0.7.4`).
- Promote to openspec/rejected/: no (all underlying invariants already live in `R-001..R-059`; this change aligns storefront assets and docs to them)

## Risks / Trade-offs

- **Cut-commit drift vs `0.7.3` tag**: Editing `packages/bizsim-pack/icon.svg` and `locale/{zh,en}.json` intentionally moves the working pack tree past the `0.7.3` cut commit; this is expected until `0.7.4` is cut and does NOT fail non-strict `pnpm verify` (`enforceCutLag` applies only at `--strict-release` or when `HEAD` sits on the tag).
- **UI screenshot maintenance**: Captures from `cafe-payback` require occasional refresh after major visual redesigns; reusing a real DSH Web + headless Chrome script keeps them grounded in actual shipped UI.

## Migration Plan

none (zero runtime state, run schema, or profile migration; existing `README.md#install-in-five-minutes` and `README.md#status` links stay intact).
