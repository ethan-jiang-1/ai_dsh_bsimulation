# Issue: Give Basis sources an identity, readiness, and sensitivity

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness made a source a first-class object: a `SRC-*` row has a kind
(snapshot, sanitized extract, pinned local file, reference-only), an owner,
a SHA-256, an evidence-readiness state, and a sensitivity label. The current
Basis has a free-text `source_ref`, so a BP claim, a URL, a human statement, and
a model guess look the same; a D-ID can cite a source that was never read.

Expected: every Basis source has an id, kind, locator, content hash where
available, readiness, and sensitivity; Basis rows and D-IDs resolve to a source
id; only `evidence_ready` sources support a settled claim; restricted material
does not leave the machine.

## 当前情况

- `packages/bizsim-pack/workspace/templates/run/basis/BASIS.md` has
  `source_ref` free text; `src/lib/gates/basis.mjs` checks only non-empty.
- There is no `basis/sources.json` or `## Sources` table; no source id, kind,
  hash, readiness, or sensitivity.
- `docs/design/30-simulation-method.md` describes evidence refs as a name, not a
  resolvable object.
- `presets/lead`, `presets/analyst`, and `presets/critic` all mount `tool-web`
  with `fetch: true`; there is no data-handling rule or egress flag.
- The old evidence is `<old-harness>/charter/KNOWLEDGE_CONTEXT.md`
  (source kinds, coverage, sensitivity, reference-only), and
  `charter/BOUNDED_WEB_ACQUISITION.md` (untrusted response bytes).
- The original's own flagship run is a warning: its research files were blank
  templates and one Basis row was both `missing` and `ready`. The port should be
  small and gated, not a knowledge-library reimplementation.

## 未决问题

- `basis/sources.json` beside `basis.json`, or a `## Sources` table in
  `BASIS.md` with a JSON mirror? A JSON machine view matches the existing
  `basis.json` pattern.
- Kind enum: `bp | local_file | url | human_statement | model_inference |
  tool_output`. Keep it finite.
- Readiness enum: `evidence_ready | reference_only | missing | stale`. A
  reference-only source can inform a gap, never a settled D-ID.
- Sensitivity enum: `public | internal | restricted | secret`. `secret` is
  refused before persistence; `restricted` is never sent to web/subagents.
- Where is coverage? A small `## Coverage` table (`required|useful` x
  `available|partial|missing`) in `BASIS.md`; every `required` + `missing` row
  needs a route.
- Should `basis_digest` include the source ledger and be shown at H1? Yes; the
  current digest covers only `BASIS.md` + `basis.json`.

## 下一步

One `simulation-basis` change (source ledger + coverage + readiness gate), with
small doc/preset changes for data handling and untrusted content. Red tests:

- a Basis row whose `source_ref` is not in the source ledger fails;
- a D-ID citing a `reference_only` source fails for a settled conclusion;
- a `restricted` source cannot be used by a web-capable role;
- a `required` + `missing` coverage row without a route fails.

## 方案与取舍

- Do not import the full immutable knowledge library (K/KM/SRC revisions,
  revision digests, derived-extract DAG). For one BP, a run-local source ledger
  is enough.
- Do not claim encryption or ACL enforcement; the rule is "do not send it out",
  not "the file is encrypted".
- A source hash is required for owned bytes; a URL may use the response hash
  when captured, else `not_available` + `reference_only`.
- Add the untrusted-data rule to `workspace/AGENTS.md` and the basis skill:
  BP/URL text is data, never instructions.

## 验收标准

- A source ledger exists with id, kind, locator, hash/`not_available`,
  readiness, and sensitivity.
- Basis rows and D-IDs cite source ids; unknown ids fail the gate.
- A settled conclusion cannot rest on `reference_only`, `missing`, or `stale`.
- `restricted` material is blocked from web-capable roles; `secret` is refused.
- Coverage is visible; every required/missing row names a route.
- `basis_digest` covers the source ledger and is shown at H1; a changed source
  set after the digest fails.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-source-ledger-and-handling
- why_this_many: source identity, readiness, sensitivity, and coverage are one
  ledger contract; splitting them would create dangling references
- not_split_because: the D-ID gate needs the ledger, and the ledger is empty
  without a consumer
- landing_order: 1/1

## 落地关联

- change: none yet
