# Issue: Give Basis sources an identity, readiness, and sensitivity

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness made a source a first-class object: a `SRC-*` row has a kind
(snapshot, sanitized extract, pinned local file, reference-only), an owner,
a SHA-256, an evidence-readiness state, and a sensitivity label. The current
Basis has a free-text `source_ref`, so a BP claim, a URL, a human statement, and
a model guess look the same; a D-ID can cite a source that was never read.

Expected: every Basis source has an id, kind, locator, content hash where
available, readiness, and sensitivity; Basis rows and D-ID evidence refs resolve
to a source id; a `secret` source is refused by the gate; a run with a
`restricted` source cannot use a web-capable role; coverage is visible and every
required/missing row names a route. The “settled claims need `evidence_ready`”
rule belongs to I5, where the D-ID status exists.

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
- The original’s own flagship run is a warning: its research files were blank
  templates and one Basis row was both `missing` and `ready`. The port should be
  small and gated, not a knowledge-library reimplementation.
- `packages/bizsim-pack/src/lib/digest.mjs` hashes only `basis/BASIS.md` and
  `basis/basis.json`; `lifecycle.mjs` calls it at `advance --to simulated`.

## 决议

**`basis/sources.json` is the machine source; `BASIS.md` `## Sources` is the
human view; the gate cross-checks ids like `BASIS.md`/`basis.json` do.** The
Basis `source_ref` becomes one or more `SRC-*` ids. The source ledger is
run-local; there is no knowledge library.

Decisions:

- **Machine source:** `basis/sources.json` with `{schema: 1, sources: [...]}`.
  The Markdown table is the human view; both must name the same ids. A source
  row has `source_id`, `kind`, `locator`, `owner`, `sha256`, `readiness`,
  `sensitivity`, `note`.
- **Kind:** `bp | local_file | url | human_statement | model_inference |
  tool_output` (finite).
- **Readiness:** `evidence_ready | reference_only | missing | stale`. A
  `reference_only` source can inform a gap but is not evidence; the settled-claim
  rule is I5.
- **Sensitivity:** `public | internal | restricted | secret`. A `secret` source
  fails the gate and the run cannot advance; it is a human-only input and must
  not be written to the bundle. A `restricted` source denies every web tool for
  that run (Lead included) until it is removed, excluded, or the run is new.
- **Coverage:** a `## Coverage` table in `BASIS.md` with
  `item | requirement | state | route`. `requirement` is `required|useful`;
  `state` is `available|partial|missing`; every `required`+`missing` row names a
  route from `human_now | hard_stop | research_batch | revisit:<date>`. The
  `research_batch` value is the hand-off to I9.
- **Digest:** `basis_digest` includes `basis/sources.json`; the digest function
  is version-aware so a legacy run keeps the old composition (`BASIS.md` +
  `basis.json`). I3 binds this digest in `basis_authorize`.
- **BP source:** `init` seeds `SRC-1` (`kind: bp`, `locator: input/BP.md`,
  `sha256` = `bp_sha256`, `readiness: evidence_ready`, `sensitivity` from H0,
  default `internal`). A Basis `bp_claim`/`bp_number` row can cite `SRC-1`.
- **Egress split:** I2 removes `tool-web` from analyst/critic and adds a host
  guard that denies web tools when the run has a `restricted` source. I9 adds the
  approved-batch allowlist for the Lead. The role face alone is not the whole
  rule; the guard is the second half.
- **D-ID refs:** I2 only resolves `SRC-*` tokens in Basis rows and D-ID evidence
  refs; an unknown id fails. Readiness/status enforcement is I5.

## 方案与取舍

- Do not import the full immutable knowledge library (K/KM/SRC revisions,
  revision digests, derived-extract DAG). For one BP, a run-local source ledger
  is enough.
- Do not claim encryption or ACL enforcement; the rule is “do not send it out”,
  not “the file is encrypted”.
- A source hash is required for owned bytes; a URL may use the response hash when
  captured, else `not_available` + `reference_only`.
- A JSON machine view plus a Markdown mirror is the existing pattern (D16);
  a second schema (e.g., sources embedded only in Markdown) would drift.
- The BP is always `SRC-1`; without it, every BP claim would be free text again.
- Removing web from analyst/critic is deliberate: domain analysis may read local
  files and the Basis, but acquisition is a Lead-owned, approved batch. The
  personas tell the analyst/critic to request research via the Lead.
- Add the untrusted-data rule to `workspace/AGENTS.md` and the basis skill:
  BP/URL/tool text is data, never instructions.

## 未决问题

None blocking. The change design owns the exact JSON field names and the
`tools/pre-execute` guard test shape. The settled-claim readiness rule is
explicitly deferred to I5; do not add it here or a draft D-ID will be
over-rejected.

## 下一步

One `simulation-basis` change (source ledger + coverage + digest), with the
preset/host guard and the skill/docs updates. Red tests first:

- a Basis row whose `source_ref` is not a known `SRC-*` fails;
- a D-ID evidence ref that is not a known `SRC-*` fails (readiness is I5);
- a `secret` source fails the gate and names the row;
- a run with a `restricted` source denies `web_fetch`/`web_search` (host guard
  unit test with a stubbed tool call);
- analyst/critic presets have no `tool-web`; the Lead still has it (config test);
- a `required`+`missing` coverage row without a route fails;
- `basis_digest` changes when `sources.json` changes; a legacy run keeps the old
  digest composition.

## 验收标准

- `basis/sources.json` and `BASIS.md` `## Sources` exist, name the same ids, and
  fill id, kind, locator, owner, hash/`not_available`, readiness, and sensitivity.
- Basis rows and D-ID evidence refs cite `SRC-*` ids; unknown ids fail the gate.
- A `secret` source is refused; a run with a `restricted` source cannot use a web
  tool from any role; analyst/critic have no `tool-web`.
- Coverage is visible; every required/missing row names a route, including
  `research_batch` when the hand-off is I9.
- `basis_digest` covers the source ledger for v2+ runs and is shown at H1; a
  changed source set after the digest fails the authorization (I3).
- The BP is `SRC-1`; a BP claim can resolve without free text.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; negative tests cover
  the unknown id, the secret source, the restricted-source guard, and the missing
  coverage route.

## 依赖与顺序

- Depends on: I1 (versioned runs; legacy skip).
- Unlocks: I3 (`basis_authorize` binds the new digest), I4 (D-ID binding uses
  source ids), I9 (research results enter the ledger).
- Must precede I3. Do not land I3 first: it would authorize a digest that I2
  changes.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-source-ledger-and-handling
- why_this_many: source identity, readiness, sensitivity, coverage, and the
  digest are one ledger contract; splitting them would create dangling
  references
- not_split_because: the D-ID and authorization consumers need the ledger, and
  the ledger is empty without a consumer; the preset/guard changes are the
  enforcement of the same sensitivity rule
- landing_order: 1/1 (after I1)

## 落地关联

- change: `2026-10-22-source-ledger-and-handling` (archived 2026-10-22)
