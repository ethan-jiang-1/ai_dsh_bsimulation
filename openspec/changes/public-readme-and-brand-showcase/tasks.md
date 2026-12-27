# Tasks

## 1. Brand, license, root registry, and bilingual gates (S1)

- [x] 1.1 Redraw `packages/bizsim-pack/icon.svg` (`64×64` Compass motif matching `BizSimMark`) and align `packages/bizsim-pack/locale/{zh,en}.json` titles and descriptions
- [x] 1.2 Add root MIT `LICENSE` (mirroring `packages/bizsim-pack/LICENSE`) and register `LICENSE` and `README.en.md` (`human:2026-12-28`) in `docs/engineering/repo-hygiene.md#root-layout-registry`
- [x] 1.3 Extend `checks/terms.ts`, `tools/release/status.ts`, `tests/checks/release/release-status.test.ts`, `.github/workflows/release-canary.yml`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/readme-facts.spec.ts`, and `tests/contracts/readme-manual-commands.spec.ts` to cover Chinese primary `README.md` and English `README.en.md`

## 2. Hero SVGs and real-UI screenshots (S2)

- [x] 2.1 Build pack (`pnpm build:pack`) and create `docs/assets/hero-light.svg` and `docs/assets/hero-dark.svg` using the Compass motif
- [x] 2.2 Capture four redacted Chinese UI screenshots via isolated DSH Web + headless Chrome on `cafe-payback` (`docs/assets/readme-first-screen.png`, `docs/assets/readme-decision-brief.png`, `docs/assets/readme-cases-hub.png`, `docs/assets/readme-process-cockpit.png`), verify sizes `< 1 MiB` (93–187 KiB), visually inspect every image and SVG preview, and remove temporary `runtime/tmp/readme-shots/`

## 3. Bilingual root READMEs (S3)

- [x] 3.1 Rewrite root `README.md` (Chinese primary, 9-section Style A+C+B, preserving `#install-in-five-minutes`, `#status`, `release-status` markers, manual command subset, zero internal terms in top 25 lines, zero numeric inventory counts)
- [x] 3.2 Write full English `README.en.md` mirroring the same 9 sections, badges, links, and honest `0.7.3` tarball install contract

## 4. Sighting & verification (S4)

- [x] 4.1 Real entry: visually inspected rendered `icon.svg` (light/dark pair), `hero-light.svg`, `hero-dark.svg`, and all four `docs/assets/*.png` captures plus verified both READMEs with `git add -N` on new tracked files
- [x] 4.2 Falsifier: verified bilingual contract tests (`readme-facts.spec.ts`, `readme-manual-commands.spec.ts`, `release-status.test.ts`) went RED before writing `README.en.md`, then settled GREEN under `pnpm build:pack`, `pnpm release:status --check`, `pnpm test:docs`, `pnpm test:bilingual`, `pnpm test:checks`, `pnpm verify` (31/32 gates green before filling `Delivery Record`), and `pnpm openspec:check`

## Delivery Record

- 外部行为: Root `README.md` is now the Chinese primary open-source storefront paired with full English `README.en.md` (Style A+C+B), root MIT `LICENSE`, unified Compass `icon.svg` + `locale/{zh,en}.json` titles (`商业推演 · BizSim` / `BizSim`), light/dark Compass Hero SVGs, and four fresh redacted Chinese Web UI captures (`93–187 KiB` each) in `docs/assets/`, preserving `#install-in-five-minutes`, `#status`, `release-status` markers, `0.7.3` local tarball install honesty (`R-012`), and bilingual README contract checks.
- 影响面: `.github/workflows/release-canary.yml`, `LICENSE`, `README.en.md`, `README.md`, `_backlog/research/README.md`, `_backlog/research/2026-12-28-dsh-plugin-readme-and-brand-showcase/`, `_backlog/issues/2026-12-28-public-readme-and-brand-showcase.md`, `checks/terms.ts`, `docs/assets/hero-dark.svg`, `docs/assets/hero-light.svg`, `docs/assets/readme-cases-hub.png`, `docs/assets/readme-decision-brief.png`, `docs/assets/readme-first-screen.png`, `docs/assets/readme-process-cockpit.png`, `docs/engineering/repo-hygiene.md`, `packages/bizsim-pack/icon.svg`, `packages/bizsim-pack/locale/en.json`, `packages/bizsim-pack/locale/zh.json`, `tests/checks/release/release-status.test.ts`, `tests/contracts/doc-contract.spec.ts`, `tests/contracts/readme-facts.spec.ts`, `tests/contracts/readme-manual-commands.spec.ts`, `tools/release/status.ts`
- 验收面: L0, L1
- 证据等级: deterministic test, controlled observation
- 失败类: rule drift / broken anchors / stale install commands / brand mismatch / oversized assets / unregistered root entries
- 选层理由: contract tests (`test:docs`, `test:bilingual`, `test:checks`) and `pnpm verify` deterministically catch README anchor, command, term, release-status, pack, and hygiene regressions; real isolated DSH Web + headless Chrome captures prove the screenshots depict the current UI
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack`, `pnpm release:status --check`, `pnpm test:docs` (159 executed, 0 skipped), `pnpm test:bilingual` (66+41 passed), `pnpm test:checks` (126 files / 1087 passed), `pnpm verify` (31/32 passed incl. `pack-artifact` + `pack-install`; only `openspec` flagged pending `Delivery Record`), `pnpm openspec:check`, `pnpm verify:fast`
- 证据坐标: `runtime/reports/test/docs.json`, `runtime/reports/verify/2026-12-27T17-06-33-475Z.json`, `docs/assets/hero-light.svg`, `docs/assets/hero-dark.svg`, `docs/assets/readme-first-screen.png`, `docs/assets/readme-decision-brief.png`, `docs/assets/readme-cases-hub.png`, `docs/assets/readme-process-cockpit.png`, `packages/bizsim-pack/icon.svg`
- 先红检查: `pnpm vitest run --config vitest.config.ts --project node tests/contracts/readme-facts.spec.ts tests/contracts/readme-manual-commands.spec.ts tests/checks/release/release-status.test.ts` failed RED (`3 failed`, missing `README.en.md`) before writing the bilingual READMEs, then passed GREEN in `pnpm test:docs` (159/159) and `pnpm test:checks` (1087/1087)
- 未执行的检查: `pnpm test` (full runtime matrix not required for docs/brand/icon change with zero `packages/bizsim-pack/src/` edits), `pnpm test:mutants`, L4 human walkthrough (`T-023`)
- 删除项: removed retired `R-039` `新建推演` screenshot and cropped English narrow-rail brief screenshot from `docs/assets/`, and removed stale Dec 15–16 rc.2 probe narrative from root `README.md`

## Deviation Register

- none: executed S0–S4 as scoped and verified all touched gates before commit and archive (R-012 keeps tagged 0.7.3 tarball immutable until 0.7.4).
