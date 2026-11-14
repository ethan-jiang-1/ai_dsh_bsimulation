# Tasks

## 1. Red first, then the gate

- [x] 1.1 Add failing tests in `tests/checks/research-shape.test.mjs`: an unknown thread subdirectory; a Markdown file under an asset group; a single-file asset group; a nested directory under `candidates/`; and an index row that names a missing thread. Also add a compliant case with `candidates/`, `diagrams/`, and `ux/` present. Run `node --test tests/checks/research-shape.test.mjs`; record the red.
- [x] 1.2 Implement the thread-tree walk, the closed subdirectory set, the flat asset-group rule, the Markdown placement rule, and the two-way index check in `checks/gates/research.mjs`.
- [x] 1.3 Update `_backlog/research/README.md` to the closed set and add the durable rule to `docs/decisions.md`.

## 2. Sighting

- [x] 2.1 Real entry: create `analysis/raw.md` under the live research thread (`2026-11-13-notes-discipline-borrow`), run `pnpm openspec:check`, record the failure and its path, then remove the file.
- [x] 2.2 Falsifier: remove the unknown-subdirectory branch from `checkResearchShape` and confirm `node --test tests/checks/research-shape.test.mjs` goes red; restore the branch.

## Delivery Record

- 外部行为: the research shape gate now rejects an unknown thread subdirectory, a Markdown file inside an asset group, a nested thread-subdirectory, a single-file asset group, and an index row for a missing thread; the shelf index and the directory are checked two ways. No product behavior changes.
- 影响面: `checks/gates/research.mjs`; `tests/checks/research-shape.test.mjs`; `_backlog/research/README.md`; `docs/decisions.md` (D136).
- 验收面: none
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/research-shape.test.mjs` — 11 pass / 5 fail before the implementation; 16 pass after. Real entry: `analysis/raw.md` under the live thread made `pnpm openspec:check` fail with `unknown thread subdirectory: analysis`; removing it cleared the research error. Falsifier: removing the unknown-subdirectory branch made the focused test fail (1 fail); restoring it returned 16 pass. `pnpm test:checks` — 285 tests / 285 pass / 49 files in 10.9s. `pnpm openspec:check` — PASS after the record was filled. `pnpm verify:fast` — every gate passes except `docs-links`, which fails only on 3 pre-existing untracked bug cards (tests/lib/gates/plan.spec.mjs, tests/cli/publish.e2e.mjs, tests/cli/setup-boundaries.e2e.mjs; all missing today); this change adds no docs-links error.
- 证据坐标: `tests/checks/research-shape.test.mjs` (new cases for unknown subdirectory, asset Markdown, asset count, nested candidates, reverse index); `checks/gates/research.mjs` (`threadTreeErrors`, `indexedThreads`); `pnpm openspec:check` output.
- 先红检查: 5 new tests failed before the implementation (11 pass / 5 fail); the real-entry probe failed with `unknown thread subdirectory: analysis`; the falsifier failed (1 fail) when the branch was removed.
- 未执行的检查: `pnpm test` (all lanes) and `pnpm verify` (full, including pack) were not run; this is a tooling shape gate whose applicable evidence is the checks lane, `pnpm openspec:check`, and `pnpm verify:fast`.

## Deviation Register

- docs-links: the first proposal/tasks draft named the probe's exact repo path, so the docs-links gate resolved it as a missing inline path; rephrased to `analysis/raw.md` under the live thread. No behavior change; the fix is in this change.
