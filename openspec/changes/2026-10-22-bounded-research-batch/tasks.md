# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/research.test.mjs`: a plan/approve/record/accept sequence;
  a result without hash/time fails; an unapproved URL is denied by the guard;
  `web_search` is denied; a post-H1 fetch is denied; a legacy run delegates.
- [x] 1.2 `bsim research plan` rejects a bad URL/limit; `approve` needs a plan;
  `record` adds a reference-only source; `accept` needs a DEC reviewer.
- [x] 1.3 The Lead preset has `search: false`; analyst/critic have no web.

## 2. Implementation

- [x] 2.1 `research.mjs`: plan/result validation/read/write helpers.
- [x] 2.2 `commands/research.mjs` + CLI: plan/approve/record/accept.
- [x] 2.3 `ledger.mjs`: `research_approve`.
- [x] 2.4 `hitl/egress.mjs` + `src/index.js`: exact-URL/phase/approved guard.
- [x] 2.5 Lead preset `search: false`.
- [x] 2.6 `research/` templates; workspace gate required.
- [x] 2.7 H0 preview in the intake skill.

## 3. Docs

- [x] 3.1 playbook research section; design/30/50; AGENTS/NODES;
  `docs/decisions.md` (D27).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: a v2+ `web_fetch` is allowed only for an exact URL in a human-approved
  `research/plan.json` before `reviewed`; `web_search` is denied; a
  restricted/secret run and a missing plan fail closed. `research record` adds
  provenance and a reference-only `SRC-*`; `research accept` at `reviewed` with a
  DEC makes it evidence-ready.
- 影响面: research module/commands, host guard, Lead preset, templates, ledger,
  run manual/NODES, docs, tests. Additive; no run-schema bump; legacy delegates.
- 实际跑了什么: `pnpm test` — 275 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; research/egress tests cover approval, exact URL,
  search denial, freeze, provenance, pre-simulation, and DEC accept.
- 未执行的检查: no live public fetch; no DNS/TLS/redirect-hop inspection; no
  per-session byte counter (the finite URL list is the bound).

## Deviation Register

- Readiness is review state: the frozen Basis digest canonicalizes the
  `readiness`/`reviewed_by` fields (and the Markdown readiness cell). This lets
  `research accept` happen at H1 without invalidating the frozen material
  identity. The source set/locator/hash remain frozen.
- `research record` is restricted to `intake|framed|basis`; a late capture is a
  new run/plan. `research accept` is at `reviewed`.
- The Lead preset removes `web_search`; the guard also denies it. No new tool.
