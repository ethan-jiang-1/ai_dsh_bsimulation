# Tasks

## 1. Projection v2

- [ ] 1.1 Red tests: the v2 shape (run/readiness/brief/missing/process/ask/
  provenance/audit/final/legacy/errors); a v9 run with a brief; a v9 run with
  no brief is `not_ready`; a v8 run is `legacy`; a truncated `DECISION.json`
  degrades with `errors[]`; a non-run path is 404; two reads are byte-identical.
- [ ] 1.2 Implement `src/cockpit/projection.mjs` over `briefStatus`/`readBrief`
  and `phaseGates`; read only known files, no cache, no write.

## 2. Sidebar Brief and one store

- [ ] 2.1 Red tests: the client injects `uiConversation`/`locale`; the manifest
  adds `@deepseek-ai/dsh-client-ui-conversation`; one store subscription feeds
  both surfaces; the compact body uses the same call/crux/ask values.
- [ ] 2.2 Rebuild the `sidebarRightTabs` body as the compact `Brief`: two
  cards, the call/crux/ask, FINAL link, no tables, no internal vocabulary.
- [ ] 2.3 Red test + implementation: a visible surface polls at ≤2s, hides
  cleanly, refetches on focus; a stale region is not invented.

## 3. Decision view, locale, tokens

- [ ] 3.1 Red tests: one `conversation.view` `bizsim-decision` registration; a
  locale-bound label; the view reads the same store; no hardcoded hex; no
  `runs/` scan; no answer control.
- [ ] 3.2 Implement the `Decision` view: the eight blocks, the instrument, the
  ask read-only, FINAL/preview links; `Open full case` activates it.
- [ ] 3.3 Register the `bizsim` locale namespace (`zh`, `en`) and replace the
  hardcoded hex with `ui-primitives` tokens.

## 4. Docs, live check, closeout

- [ ] 4.1 Update `docs/design/40-cockpit.md`, the cockpit spec's projection
  prose, `docs/spec-trace.md` proof rows, and the v1/v2 evidence note.
- [ ] 4.2 Run the narrowest live check: the dev Web profile on 3132, dark +
  `zh-CN` at 390px and 1280px, keyboard-only, no console errors; record what
  ran. If the browser check is unavailable, record the deviation and do not
  claim it.
- [ ] 4.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [ ] 4.4 Archive with `openspec archive --yes`; update the issue's
  `## 落地关联`; close it with `pnpm backlog:move ... --status 已结 --archive`;
  scan triggers and record why T-004/T-013 do not fire.

## Delivery Record

- 外部行为: pending
- 影响面: pending
- 实际跑了什么: pending
- 未执行的检查: pending

## Deviation Register

- none: pending implementation
