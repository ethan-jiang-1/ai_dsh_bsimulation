# Tasks

## 1. Host projection

- [ ] 1.1 Red test: `POST /bizsim/cases` accepts at most 50 workspace paths,
  validates each run directory, returns metadata, reads only those paths, and
  writes nothing; a non-run path returns `isRun: false`.
- [ ] 1.2 Implement the route with the existing read-route pattern; reuse the
  projection's run validation/read helpers; no recursive `runs/` walk.

## 2. Cases page

- [ ] 2.1 Red test: the client registers a second `sidebarRightTabs` page type
  `BizSim Cases`; it reads the `workspaces` snapshot, posts the bounded paths,
  and opens a case through `sessions.create` + `uiWorkspace.openSession`.
- [ ] 2.2 Implement the page type, guide entry, list/join, loading/error, and
  open action. The cockpit page stays one-run and unchanged.
- [ ] 2.3 Live check: at least two run cases listed with question/phase; open one;
  screenshot; no client `runs/` scan; 0 console errors.

## 3. Docs and closeout

- [ ] 3.1 Update `docs/design/40-cockpit.md`, `docs/spec-trace.md`,
  `docs/decisions.md`, and the evidence note.
- [ ] 3.2 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [ ] 3.3 Archive; update the issue's `## 落地关联`; close it; resolve T-013.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
