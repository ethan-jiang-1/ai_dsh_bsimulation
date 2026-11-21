# Design

## Context

The live registrations register four tabs (`dsh-bizsim-pack`, `dsh-bizsim-cases`,
`dsh-bizsim-process`, `bizsim-settings`) and one Decision view. `新建推演` is not
registered, but the install README, package README, client README, cockpit design,
install-manual generator, probe, dictionary, and a dead `NewCaseTab` export still
name or carry it. The cockpit spec's tab lists still include it and contradict
the existing "one entry" requirement. The no-case hint also names it and mixes
the English `Cases` into the Chinese copy.

## Goals / Non-Goals

Goals: one documented tab set derived from the live registration; one live entry
in every carrier; no dead surface; one bilingual hint. Non-goals: a new entry, a
tab registration change, a route removal, or a client behavior change.

## Decisions

1. **The live registration is the tab-set source.** A guard applies the client
   and compares the four registered ids/titles with the client README and design;
   the spec is corrected by the change delta.
2. **Retire the dead surface.** Delete `NewCaseTab`/`NewCaseForm` and
   `NEW_ID`/`NEW_KIND`; keep `POST /bizsim/cases/new` because the spec allows CLI
   and tests to use it.
3. **One hint, two locales.** `brief.noCaseHint` names `案件` and the new-session
   + pasted-BP entry in zh, and `Cases` + the same entry in en; no bare `Cases` in
   the zh string.
4. **Sweep the generators, not the artifact.** The manual text is fixed in
   `tools/release/export-dist.mjs` and `_dist/安装手册.md` is regenerated at the
   Wave 5 release cut.

## Alternatives

- **Keep the dead form as a convenience** (lost): it is unreachable and would
  lure the next agent to re-register the retired entry.
- **Ban the phrase globally** (lost): the decisions log keeps D80 as history; the
  guard scopes to live carriers and the spec is corrected by the delta.
- **Change the four live tabs** (lost): `Run settings` is the current fourth tab;
  the one-entry rule is already decided.

## Risks / Trade-offs

- The spec Purpose header still names four tabs; the requirement delta corrects
  the authoritative requirements, and the Purpose is a prose summary. The change
  records this as a residual if the archive does not rewrite it.
- The generated manual is tracked; the Wave 5 `export-dist` must run after the
  pack source settles.

## Migration Plan

No migration. Docs/copy/dead-code only; the live tabs and route are unchanged.
