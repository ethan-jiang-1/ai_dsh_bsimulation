# Tasks

## 1. Red checks and real-page assets

- [x] 1.1 Add `tests/checks/readme-manual-commands.test.mjs`: README commands are a subset of the manual (with a non-empty assertion), the three-command install triplet is in order, and `## Status` survives. Verify by running `node --test tests/checks/readme-manual-commands.test.mjs` and recording the expected red failure against the current README.
- [x] 1.2 Copy the two dated real-page renders to `docs/assets/readme-first-screen.png` and `docs/assets/readme-decision-brief.png`; verify the files open, contain no token, and are referenced with alt text.

## 2. Manual source and generated artifact

- [x] 2.1 Rewrite the manual template in `checks/release/export-dist.mjs` without changing the twelve headings: local tarball first, Plugins page second, registry/market after publication, first-simulation steps in §五, visible signs before `--dump-config` in §六, user settings before patch layers in §七, `$DSH_HOME` default, and compressed evidence in §十二. Verify with `pnpm export-dist` and the manual tests.
- [x] 2.2 Run `node --test tests/checks/manual-shape.test.mjs tests/checks/manual-facts.test.mjs tests/checks/install-surface.test.mjs`; verify the generated manual still repeats the facts and keeps the host install order.

## 3. README and owner surfaces

- [x] 3.1 Rewrite `README.md` as the product page: outcome, five-minute install, first simulation, artifact tree, troubleshooting, one developer routing line, `## Status`, and `## Install in five minutes`. Verify with `node --test tests/contracts/doc-contract.test.mjs tests/checks/readme-manual-commands.test.mjs` and a line count at or below 130.
- [x] 3.2 Update `AGENTS.md`'s install anchor, the `docs/guides/66-standalone.md` bootstrap order, the `docs/guides/68-distribution.md` owner sentence, the `docs/00-index.md` install route, and the D113 line. Verify with `pnpm openspec:check` and the docs-links gate.

## 4. Evidence and delivery

- [x] 4.1 Run the cold-read proxy (a reader given only the README answers the seven questions; record every gap) and a clean-shell check that `DSH_HOME` resolves to `$HOME/.dsh`; record the answers and command output in the change's Delivery Record or design.
- [x] 4.2 Run `pnpm verify`, `pnpm test`, and `pnpm openspec:check`; update the Delivery Record from the actual output; run the independent review and record the review result and any fixes.

## Delivery Record

- 外部行为: The root README becomes the product page; the generated manual keeps its twelve headings but teaches the currently installable local tarball first, visible success signs before `--dump-config`, and user settings before patch layers. README commands are a subset of the manual; a clean shell defines `DSH_HOME`; 66 puts the host commands before the optional setup; D113 records the owner rule.
- 影响面: `README.md`, `checks/release/export-dist.mjs`, `_dist/安装手册.md`, the new README/manual command test, `AGENTS.md`, `docs/guides/66-standalone.md`, `docs/guides/68-distribution.md`, `docs/00-index.md`, `docs/decisions.md`, and two `docs/assets/` screenshots.
- 验收面: L0
- 证据等级: deterministic test, controlled observation
- 实际跑了什么: `node --test tests/checks/readme-manual-commands.test.mjs` — red first (1 fail: five README commands missing from the manual), green after (6/6); `pnpm export-dist` regenerated the 253-line manual and 0.5.0 tarball; `node --test tests/checks/manual-shape.test.mjs tests/checks/manual-facts.test.mjs tests/checks/install-surface.test.mjs` 10/10; `node --test tests/contracts/doc-contract.test.mjs` 18/18; `env -u DSH_HOME bash -lc 'export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"; printf "%s\n" "$DSH_HOME"'` printed the default home (`$HOME/.dsh`); `pnpm verify` PASS (17 gates); `pnpm test` 990 pass / 0 fail; `pnpm test:coverage` PASS (85 product files); `pnpm openspec:check` PASS; cold-read proxy 7/7 with gaps recorded in design; independent standards and spec reviews returned no remaining hard findings after one fix round.
- 未执行的检查: a full clean-home install replay of the README block was not run (the `pack-install` verify gate installs the real tarball into a temp home); human acceptance #1 (human cold read) and #9 (install from the README) remain open.

## Deviation Register

- D107 → D113: the planned decision id was already taken by the local-gates decision; the new row is D113. Basis: docs/decisions.md; landing place: D113 and the design.
- The cold-read was an agent proxy, not a human reader; it is a controlled observation, and the card's human acceptance #1 and #9 remain open and block archive.
- The screenshots are existing real-page renders (2026-11-03/05), not a fresh probe; they are labelled with dates in the alt text and the design.
- 66's setup block now uses the installed pack path with an explicit `DSH_HOME` export, not only a reorder. Basis: setup requires the pack to be a profile layer, so the source-relative command was not runnable before install; landing place: 66 and the design.
- README gained cold-read clarifications (BP/H0-H2 glossary, tarball provenance, Ctrl-C/port, support route, destructive wording) beyond the proposal's bullet list. Basis: the cold-read proxy gaps; landing place: README and the design's cold-read section.

## Workflow follow-up

- Run the independent review before archive; record the reviewer and note.
- Ask the user for the card's acceptance #1 (human cold read) and #9 (install from the README); do not close before them.
- After acceptance, archive with `pnpm openspec:archive readme-manual-user-path --issue 2026-11-08-user-facing-readme-and-install-guide --close --review user --skip-specs`, then regenerate the archive index if the closeout requires it.
