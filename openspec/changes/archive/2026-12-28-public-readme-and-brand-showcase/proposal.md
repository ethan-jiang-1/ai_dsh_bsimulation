# Proposal: public-readme-and-brand-showcase

## Why

The repository root `README.md` is currently English-only (129 lines, tight against a 130-line cap), mixes visitor onboarding with internal release/probe chronology, lacks a root MIT `LICENSE`, and displays outdated November 2026 screenshots — including the retired `新建推演` entry rejected in `R-039`. Meanwhile, `packages/bizsim-pack/icon.svg` shows an unrelated four-box flowchart instead of the client Compass motif (`BizSimMark`), and `locale/{zh,en}.json` titles diverge from the sidebar brand (`商业推演 · BizSim` / `BizSim`).

The user decided on a **Chinese primary `README.md` + English `README.en.md`** pairing and delegated decisions #2–#4 to the project owner. This change adopts **Style A (distribution product landing) + Style C (`Why` & governed-flow narrative) + Style B (install guardrails)**, unifies the Compass visual identity, refreshes redacted real-UI captures inside existing `docs/assets/`, adds root `LICENSE`, and aligns bilingual README contracts while keeping tagged `0.7.3` immutable (`R-012`).

## 可观察断言

- 入口: Repository root `README.md` (Chinese primary) and `README.en.md` (English twin), `packages/bizsim-pack/icon.svg`, `docs/assets/`, and `pnpm verify` / `pnpm test:docs`
- 看到: Visitors see light/dark Compass Hero banners, four fresh redacted Chinese UI screenshots (Intake Desk, full-width Decision Studio on `cafe-payback`, Cases Master-Detail Hub, and Process cockpit), a `Why BizSim` comparison table, a governed-run Mermaid diagram, honest `0.7.3` tarball install steps, root MIT `LICENSE`, and `icon.svg` matching `BizSimMark`.
- 反例: Removing a status anchor, adding a retired term, introducing a stale tarball version or unverified command outside `_dist/安装手册.md`, exceeding the README line budget, leaving `LICENSE`/`README.en.md` unregistered in the root layout registry, or breaking links fails `pnpm verify`, `pnpm test:docs`, or `pnpm release:status --check`.

## What Changes

- Redraw `packages/bizsim-pack/icon.svg` as a crisp `64×64` geometric Compass emblem matching `BizSimMark`, and sync `packages/bizsim-pack/locale/{zh,en}.json` `meta.title` and `meta.description` to `商业推演 · BizSim` / `BizSim`.
- Add root MIT `LICENSE` mirroring `packages/bizsim-pack/LICENSE`, and register `LICENSE` and `README.en.md` (`human:2026-12-28`) in `docs/engineering/repo-hygiene.md#root-layout-registry`.
- Create `docs/assets/hero-light.svg` and `docs/assets/hero-dark.svg` using the Compass motif, and recapture four fresh redacted Chinese UI screenshots (`readme-first-screen.png`, `readme-decision-brief.png`, `readme-cases-hub.png`, `readme-process-cockpit.png`) into existing `docs/assets/` using `cafe-payback` and the real DSH Web UI.
- Rewrite root `README.md` (Chinese primary, preserving `#install-in-five-minutes` and `#status` anchors) and add full non-machine-translated `README.en.md` using the 9-section Style A+C+B structure with honest `0.7.3` local tarball install steps and collapsed maintainer notes.
- Extend `checks/terms.ts`, `tools/release/status.ts`, `tests/checks/release/release-status.test.ts`, `.github/workflows/release-canary.yml`, `tests/contracts/doc-contract.spec.ts` (`README.md` / `README.en.md` budget `360`), `tests/contracts/readme-facts.spec.ts`, and `tests/contracts/readme-manual-commands.spec.ts` to cover both root READMEs cleanly.
- 明确不做：不修改 `vendor/dsh/`（`R-001`）；不覆写或重切已打标 `0.7.3` tarball / `_dist/安装手册.md` / `artifact-manifest.json`（`R-012`）；不发布 npm 或虚构未上线安装命令；不改动 `packages/bizsim-pack/src/` 业务运行时或 UI 交互逻辑；暂缓 `640×300` 插件市场预览图至 `T-024`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/icon.svg`, `packages/bizsim-pack/locale/{zh,en}.json`, `LICENSE`, `README.md`, `README.en.md`, `docs/assets/{hero-light.svg,hero-dark.svg,readme-*.png}`, `docs/engineering/repo-hygiene.md`, `checks/terms.ts`, `tools/release/status.ts`, `.github/workflows/release-canary.yml`, `tests/checks/release/release-status.test.ts`, `tests/contracts/{doc-contract,readme-facts,readme-manual-commands}.spec.ts`
- Compatibility: Zero runtime or schema change; existing `README.md#install-in-five-minutes` and `README.md#status` links stay valid; `packages/bizsim-pack/README.md` and `_dist/安装手册.md` remain intact; next tarball cut (`0.7.4`) carries the updated `icon.svg` and `locale/*.json` (`R-012`).
- Acceptance: `pnpm build:pack`, `pnpm release:status --check`, `pnpm test:docs`, `pnpm test:bilingual`, `pnpm test:checks`, `pnpm verify`, and `pnpm openspec:check` exit 0; all new SVGs/PNGs visually inspected and `< 1 MiB` (target `<= 300 KiB` per screenshot).

## Decomposition

- source_issue: `2026-12-28-public-readme-and-brand-showcase`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: Brand icon/locale alignment, root `LICENSE`/`README.en.md` registration, refreshed `docs/assets/` visuals, bilingual root READMEs, and contract-test updates serve one cohesive storefront goal.
- not_split_because: Splitting icon/docs/assets/tests would leave intermediate broken brand parity or red README contract checks (`R-049`).
- landing_order: Single landing executing S1 (brand/license/registry/gates) -> S2 (Compass Hero SVGs + real-UI captures) -> S3 (bilingual READMEs) -> S4 (full verification & Delivery Record reconciliation).

## Change Focus

- primary owner: `README.md`, `README.en.md`, `packages/bizsim-pack/icon.svg`, `docs/assets/`
- seam: distribution
- bounded question: Does the root bilingual storefront accurately present BizSim's unified Compass identity, real current Web UI, honest `0.7.3` tarball install path, and legal/community boundaries while passing every repo gate?
- adjacent contracts: `platform/distribution` (manifest metadata & immutable tagged tarball), `cockpit/workspace-ui` (Compass `BizSimMark` motif & unified intake entry)
- evidence seam: `pnpm test:docs`, `pnpm test:bilingual`, `pnpm test:checks`, `pnpm verify`, `pnpm openspec:check`, and visual inspection of real Chrome captures
- not in scope: `vendor/dsh/` edits, runtime/client code changes, `0.7.3` tarball re-cut, npm publishing, `market-index.json`, `640×300` preview SVGs (`T-024`)
- triggered policies: `CHARTER.md` §1, §10, §16, §17

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `README.md` + `README.en.md` + `docs/assets/` + `packages/bizsim-pack/icon.svg`
- discovery entry: `README.md`
- earliest capture layer: `tests/contracts/readme-facts.spec.ts`, `tests/contracts/readme-manual-commands.spec.ts`, `tests/contracts/doc-contract.spec.ts`, `checks/gates/root.ts`, `checks/gates/hygiene.ts`, `checks/gates/docs-links.ts`
