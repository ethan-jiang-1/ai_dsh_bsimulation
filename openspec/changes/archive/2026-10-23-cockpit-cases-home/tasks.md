# Tasks

## 1. Host projection

- [x] 1.1 Red test: `POST /bizsim/cases` accepts at most 50 workspace paths,
  validates each run directory, returns metadata, reads only those paths, and
  writes nothing; a non-run path returns `isRun: false`.
- [x] 1.2 Implement the route with the existing read-route pattern; reuse the
  projection's run validation/read helpers; no recursive `runs/` walk.

## 2. Cases page

- [x] 2.1 Red test: the client registers a second `sidebarRightTabs` page type
  `BizSim Cases`; it reads the `workspaces` snapshot, posts the bounded paths,
  and opens a case through `sessions.create` + `uiWorkspace.openSession`.
- [x] 2.2 Implement the page type, guide entry, list/join, loading/error, and
  open action. The cockpit page stays one-run and unchanged.
- [x] 2.3 Live check: at least two run cases listed with question/phase; open one;
  screenshot; no client `runs/` scan; 0 console errors.

## 3. Docs and closeout

- [x] 3.1 Update `docs/design/40-cockpit.md`, `docs/spec-trace.md`,
  `docs/decisions.md`, and the evidence note.
- [x] 3.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 3.3 Archive; update the issue's `## 落地关联`; close it; resolve T-013.

## Delivery Record

- 外部行为: a second `BizSim Cases` sidebar page lists the DSH-registered run workspaces with question/phase/updated/readiness and opens a selected case in a new/reused Lead session. The cockpit page, projection, Decision view, and one-run/no-root-scan contract are unchanged; the Start guide now shows both capsules.
- 影响面: `src/cockpit/cases.mjs` (new), `src/cockpit/routes.mjs`, `src/client/client.js`, `package.json` workspace client edges, `tests/lib/cockpit-cases.test.mjs` (new), `tests/lib/cockpit.test.mjs`, `tests/contracts/cockpit-client.test.mjs`, docs/40, client README, evidence. No vendor edit, no `runs/` write.
- 实际跑了什么: host route tests 4/4; client contract 5/5; `pnpm test` 330/330; `pnpm verify` 9/9; live dev GUI at 1280: guide with both capsules, `案件` list with `sample-4` + `sample-3` + 9 non-run workspaces, `sample-4` readiness `有已记录的缺口`, `sample-3` `旧版`; Open created a `BizSim Lead` session at `sample-4`; 0 console errors; screenshots in the evidence note.
- 未执行的检查: 390/dark/mobile cases-home matrix and a 50-workspace live stress were not run; the 50 bound is covered keylessly. The DSH workspace-catalog refresh/new-case registration was not exercised live; `case-acme-ai-cost` was not in the registry and is therefore absent from the list (the no-root-scan boundary).

## Deviation Register

- Route location: the pack has no `src/server/`; the route lives with the existing read routes in `src/cockpit/routes.mjs`/`cases.mjs`.
- Start guide: the second guide entry changes the blank-session right-sidebar Start state to the guide (both capsules) instead of auto-seeding the cockpit; the cockpit is one click away and unchanged.
- Registry boundary: the cases list is the DSH workspace registry filtered to run bundles; a new case directory must be registered or opened once before it appears. The live list therefore has two registered cases and not the new `case-acme-ai-cost`.
